<?php
declare(strict_types=1);

/**
 * End-to-end test of web app sign-in with email and Apple accounts (Firebase, src/AppAccounts.php), with
 * tokens signed by a key made here. Uses its own server, database and key cache in a temporary folder.
 * Run: php tests/web-sign-in.php
 */
$dir = sys_get_temp_dir() . '/fpd-signin-' . bin2hex(random_bytes(6));
mkdir($dir, 0700);
putenv('FPD_DB_PATH=' . $dir . '/test.sqlite');
$root = dirname(__DIR__);
require $root . '/src/bootstrap.php';
if ((string) config('db_path') !== $dir . '/test.sqlite') {
    exit("config/local.php sets its own db_path; not testing on it.\n");
}

$key = openssl_pkey_new(['private_key_bits' => 2048]);
$rsa = openssl_pkey_get_details($key)['rsa'];
$b64 = static fn (string $s): string => rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
$jwks = json_encode(['expires' => time() + 3600, 'jwks' => ['keys' => [['kid' => 'test', 'kty' => 'RSA', 'n' => $b64($rsa['n']), 'e' => $b64($rsa['e'])]]]]);
file_put_contents("$dir/firebase_certs.json", $jwks);
file_put_contents("$dir/google_certs.json", $jwks);
$sign = static function (array $claims) use ($key, $b64): string {
    $part = $b64('{"alg":"RS256","kid":"test"}') . '.' . $b64(json_encode($claims));
    openssl_sign($part, $sig, $key, OPENSSL_ALGO_SHA256);
    return $part . '.' . $b64($sig);
};
$project = AppAccounts::projectId();
$fire = static fn (string $uid, int $ago = 0, ?string $google = null, bool $guest = false): string => $sign(['iss' => 'https://securetoken.google.com/' . $project, 'aud' => $project, 'sub' => $uid, 'auth_time' => time() - $ago,
    'iat' => time(), 'exp' => time() + 3600, 'firebase' => ['identities' => $google ? ['google.com' => [$google]] : []]] + ($guest ? [] : ['email' => "$uid@example.test"]));
$clientId = '123-test.apps.googleusercontent.com';
$goog = static fn (string $sub, int $ago = 0): string => $sign(['iss' => 'https://accounts.google.com', 'aud' => $clientId, 'sub' => $sub, 'email' => "g$sub@example.test", 'email_verified' => true, 'iat' => time() - $ago, 'exp' => time() + 3600]);

$pdo = Database::pdo();
$pdo->prepare("INSERT INTO app_settings (setting_key, setting_value) VALUES ('google_client_id', ?)")->execute([$clientId]);
$pdo->exec("INSERT INTO admin_users (username, password_hash) VALUES ('ann@example.test', 'x')");

$probe = stream_socket_server('tcp://127.0.0.1:0');
$addr = stream_socket_get_name($probe, false);
fclose($probe);
$server = proc_open([PHP_BINARY, '-S', $addr, '-t', $root . '/public', $root . '/public/index.php'], [1 => ['file', "$dir/log", 'w'], 2 => ['file', "$dir/log", 'a']], $pipes);
register_shutdown_function(static function () use ($server, $dir): void {
    proc_terminate($server);
    array_map('unlink', glob("$dir/*"));
    rmdir($dir);
});
for ($i = 0; $i < 50 && !@stream_socket_client('tcp://' . $addr); $i++) {
    usleep(100000);
}

$fails = 0;
$raw = '';
$call = static function (string $api, array $body, string $cookies = '') use ($addr, &$raw, $dir): array {
    $c = curl_init("http://$addr/api/v1/$api.php");
    curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_HTTPHEADER => ['Content-Type: application/json'], CURLOPT_POSTFIELDS => json_encode($body)]
        + ($cookies ? [CURLOPT_COOKIEFILE => "$dir/$cookies", CURLOPT_COOKIEJAR => "$dir/$cookies"] : []));
    $raw = (string) curl_exec($c);
    $code = curl_getinfo($c, CURLINFO_RESPONSE_CODE);
    unset($c);
    return [$code, json_decode($raw, true)];
};
$check = static function (string $what, bool $ok) use (&$fails, &$raw): void {
    echo $ok ? "ok    $what\n" : "FAIL  $what   (last reply: " . substr($raw, 0, 200) . ")\n";
    $fails += $ok ? 0 : 1;
};
$app = static fn (string $phone, string $token, bool $delete = false): array => $call('app-auth', ['client' => $phone, 'source' => 'android', 'token' => $token] + ($delete ? ['delete' => true] : []));
$plan = static fn (string $phone, string $id): array => $call('plans', ['client' => $phone, 'source' => 'android', 'plan' => ['id' => $id, 'name' => $id, 'floors' => []], 'base' => null]);
$list = static fn (string $phone): array => $call('plans', ['client' => $phone, 'source' => 'android', 'list' => true]);
$note = static fn (string $phone): array => $call('notes', ['client' => $phone, 'source' => 'android', 'notes' => [['title' => 'n', 'content' => 'c']]]);
$n = static fn (string $sql): int => (int) $pdo->query($sql)->fetchColumn();
$phone = static fn (): string => bin2hex(random_bytes(16));

// A Firebase token as the web app gets it: $how is the sign-in method, $ago seconds since the sign-in.
$web = static fn (string $uid, string $email, string $how = 'password', bool $verified = false, int $ago = 0, array $more = []): string => $sign($more + [
    'iss' => 'https://securetoken.google.com/' . $project, 'aud' => $project, 'sub' => $uid, 'email' => $email, 'email_verified' => $verified,
    'auth_time' => time() - $ago, 'iat' => time(), 'exp' => time() + 3600, 'firebase' => ['identities' => ['email' => [$email]], 'sign_in_provider' => $how]]);
$in = static fn (string $token, string $jar, string $name = ''): array => $call('auth', ['action' => 'firebase', 'token' => $token, 'name' => $name], $jar);
$who = static function (string $jar) use ($addr, $dir, &$raw): ?array {
    $c = curl_init("http://$addr/api/v1/auth.php");
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_COOKIEFILE => "$dir/$jar", CURLOPT_COOKIEJAR => "$dir/$jar"]);
    $raw = (string) curl_exec($c);
    unset($c);
    return json_decode($raw, true)['user'] ?? null;
};
$phonePlans = static function (string $jar) use ($addr, $dir, &$raw): array {
    $c = curl_init("http://$addr/api/v1/plans.php?phone=1");
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_COOKIEFILE => "$dir/$jar"]);
    $raw = (string) curl_exec($c);
    unset($c);
    return array_column(json_decode($raw, true)['plans'] ?? [], 'id');
};

// ---- one account in the apps and on the web
$eve = $phone();
$app($eve, $web('eve', 'eve@example.test'));
$plan($eve, 'eve-plan');
$r = $in($web('eve', 'eve@example.test'), 'eve', 'Eve Adams');
$check('email: signed in, with the name and method', $r[0] === 200 && $r[1]['user']['name'] === 'Eve Adams' && $r[1]['user']['method'] === 'password' && $who('eve')['email'] === 'eve@example.test');
$check('email: the same account as on the phone, with its plans', $n('SELECT COUNT(*) FROM users') === 1 && $phonePlans('eve') === ['eve-plan']);
$check('Apple: signed in', $in($web('tim', 'x1@privaterelay.example.test', 'apple.com', true), 'tim')[1]['user']['method'] === 'apple');
$check('Google on the web stays Google', $call('auth', ['action' => 'google', 'credential' => $goog('777')], 'gus')[1]['user']['method'] === 'google');
$call('auth', ['action' => 'signout'], 'tim');
$check('signing out', $who('tim') === null && $who('eve') !== null);

// ---- tokens that must not work
$users = $n('SELECT COUNT(*) FROM users');
$check('no token, nonsense, wrong signature: 401', $in('', 'x')[0] === 401 && $in('a.b.c', 'x')[0] === 401 && $in(substr($web('eve', 'eve@example.test'), 0, -6) . 'AAAAAA', 'x')[0] === 401);
$check('another project or an old token: 401', $in($web('eve', 'eve@example.test', more: ['aud' => 'other']), 'x')[0] === 401 && $in($web('eve', 'eve@example.test', more: ['exp' => time() - 900]), 'x')[0] === 401);
$check('a Google token is no Firebase token, and the other way round', $in($goog('777'), 'x')[0] === 401 && $call('auth', ['action' => 'google', 'credential' => $web('eve', 'eve@example.test')], 'x')[0] === 401);
$check('guests: 422', $in($fire('anon', 0, null, true), 'x')[0] === 422);
$check('none of them made an account or signed in', $n('SELECT COUNT(*) FROM users') === $users && $who('x') === null);

// ---- the same email address is not the same person
$in($web('fay-uid', 'gsame@example.test'), 'fay');
$call('auth', ['action' => 'google', 'credential' => $goog('same1')], 'other');
$check('same email, other sign-in: separate accounts', $n("SELECT COUNT(*) FROM users WHERE firebase_uid = 'fay-uid'") === 1 && $n("SELECT COUNT(*) FROM users WHERE google_sub = 'same1' AND firebase_uid IS NULL") === 1);

// ---- somebody registers with an address that isn't theirs; the owner then proves it is theirs
$in($web('vic', 'vic@example.test'), 'thief');
$check('unproven address: signed in', $who('thief') !== null);
$in($web('vic', 'vic@example.test', 'google.com', true, more: ['firebase' => ['identities' => ['google.com' => ['888']], 'sign_in_provider' => 'google.com']]), 'vic');
$check('the owner signs in: the earlier browser is signed out at once', $who('vic')['email'] === 'vic@example.test' && $who('thief') === null);
$in($web('vic', 'vic@example.test', 'password', true), 'vic2');
$check('later sign-ins leave the others alone', $who('vic') !== null && $who('vic2') !== null);

// ---- deleting from the web
$delete = static fn (string $token, string $jar): array => $call('auth', ['action' => 'delete', 'token' => $token], $jar);
$check('delete: signed out 401, somebody else 403, old sign-in 401', $delete($web('eve', 'eve@example.test'), 'nobody')[0] === 401 && $delete($web('tim', 'x@example.test'), 'eve')[0] === 403 && $delete($web('eve', 'eve@example.test', ago: 700), 'eve')[0] === 401);
$check('nothing was deleted by those', $who('eve') !== null && $phonePlans('eve') === ['eve-plan']);
$check('delete: account and phone plans are gone', $delete($web('eve', 'eve@example.test'), 'eve') === [200, ['ok' => true, 'app' => false]] && $who('eve') === null && $n("SELECT COUNT(*) FROM users WHERE firebase_uid = 'eve'") === 0 && $n("SELECT COUNT(*) FROM plans WHERE plan_id = 'eve-plan'") === 0);
$check('a sign-in from before the deletion doesn\'t bring it back', $in($web('eve', 'eve@example.test', ago: 60), 'eve')[0] === 401 && $n("SELECT COUNT(*) FROM users WHERE firebase_uid = 'eve'") === 0);
sleep(1);
$check('a new sign-in starts an empty account', $in($web('eve', 'eve@example.test', ago: -1), 'eve')[0] === 200 && $phonePlans('eve') === []);

$check('no PHP errors', !preg_match('/PHP (Warning|Fatal|Notice|Deprecated)/', (string) file_get_contents("$dir/log")));
echo $fails ? "$fails failed\n" : "all passed\n";
exit($fails ? 1 : 0);
