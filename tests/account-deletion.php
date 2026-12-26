<?php
declare(strict_types=1);

/**
 * End-to-end test of deleting an account from the apps and the web app (src/AccountDeletion.php), with
 * tokens signed by a key made here. Uses its own server, database and key cache in a temporary folder.
 * Run: php tests/account-deletion.php
 */
$dir = sys_get_temp_dir() . '/fpd-delete-' . bin2hex(random_bytes(6));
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

// Ann: two phones and the web app with one Google account. Bob: somebody else.
[$a1, $a2, $b] = [$phone(), $phone(), $phone()];
$check('web sign-in', $call('auth', ['action' => 'google', 'credential' => $goog('555')], 'ann')[1]['ok'] === true);
$check('app sign-ins', $app($a1, $fire('ann', 0, '555'))[0] === 200 && $app($a2, $fire('ann', 5000, '555'))[0] === 200 && $app($b, $fire('bob'))[0] === 200);
$ann = $n("SELECT id FROM users WHERE firebase_uid = 'ann'");
$plan($a1, 'a-one'); $plan($a2, 'a-two'); $plan($a1, 'a-gone'); $call('plans', ['client' => $a1, 'source' => 'android', 'delete' => 'a-gone']);
$note($a1); $note($a2); $plan($b, 'b-one'); $note($b);
$call('plans', ['client' => $phone(), 'source' => 'web', 'plan' => ['id' => 'a-web', 'name' => 'w', 'walls' => []]], 'ann');
$pdo->exec("INSERT INTO plans (owner, plan_id, source, data, user_id) VALUES ('" . PlanStore::ownerHash($a1) . "', 'a-old', 'android', '{}', $ann)"); // still under the phone's key
$check('set up: 4 plans, 2 notes, 1 deletion, 2 phones, 1 web session', $n("SELECT COUNT(*) FROM plans WHERE user_id = $ann") === 4 && $n("SELECT COUNT(*) FROM notes WHERE user_id = $ann") === 2
    && $n("SELECT COUNT(*) FROM plan_deletions WHERE user_id = $ann") === 1 && $n("SELECT COUNT(*) FROM app_devices WHERE user_id = $ann") === 2 && $n("SELECT COUNT(*) FROM user_sessions WHERE user_id = $ann") === 1);

$r = $app($a1, $fire('ann', 700, '555'), true);
$check('sign-in from 11 minutes ago: 401 reauth, nothing deleted', $r[0] === 401 && $r[1]['reauth'] === true && $n("SELECT COUNT(*) FROM users WHERE id = $ann") === 1);
$check('token without auth_time: 401', $app($a1, $sign(['iss' => 'https://securetoken.google.com/' . $project, 'aud' => $project, 'sub' => 'ann', 'email' => 'a@example.test', 'iat' => time(), 'exp' => time() + 3600]), true)[0] === 401);
$check('token signed by someone else: 401', $app($a1, substr($fire('ann'), 0, -6) . 'AAAAAA', true)[0] === 401);
$check('guest: 422', $app($a1, $fire('anon', 0, null, true), true)[0] === 422);
$check("Bob's token on Ann's phone deletes only Bob", $app($a1, $fire('bob'), true)[0] === 200 && $n("SELECT COUNT(*) FROM users WHERE id = $ann") === 1 && $n("SELECT COUNT(*) FROM plans WHERE plan_id = 'b-one'") === 0 && $n("SELECT COUNT(*) FROM plans WHERE user_id = $ann") === 4);
$app($b, $fire('bea')); $plan($b, 'bea-one'); $note($b);

$check('delete', $app($a1, $fire('ann', 60, '555'), true) === [200, ['ok' => true, 'deleted' => true]]);
$left = 0;
foreach (['plans', 'notes', 'plan_deletions', 'app_devices', 'user_sessions'] as $t) {
    $left += $n("SELECT COUNT(*) FROM $t WHERE user_id = $ann");
}
$check('everything of the account is gone, phones and web', $left === 0 && $n("SELECT COUNT(*) FROM users WHERE id = $ann") === 0 && $n("SELECT COUNT(*) FROM plans WHERE plan_id LIKE 'a-%'") === 0);
$check('another account is untouched', $list($b)[1]['plans'][0]['id'] === 'bea-one' && $n("SELECT COUNT(*) FROM notes") === 1);
$check('admin logins are untouched', $n('SELECT COUNT(*) FROM admin_users') === 1);
$check('the browser is signed out', $call('plans', ['client' => $phone(), 'source' => 'web', 'plan' => ['id' => 'x', 'walls' => []]], 'ann')[0] === 401);
$check('a second call: the same answer', $app($a1, $fire('ann', 60, '555'), true) === [200, ['ok' => true, 'deleted' => true]]);
$check('a sign-in never says deleted', !isset($app($phone(), $fire('zoe'))[1]['deleted']) && $app($phone(), $fire('zoe'), true)[0] === 200);
$check('the other phone: list is 401', $list($a2)[0] === 401);
$r = $app($a2, $fire('ann', 5000, '555'));
$check('and it can not bring the account back', $r[0] === 401 && $r[1]['reauth'] === true && $n('SELECT COUNT(*) FROM users') === 1);
sleep(1);
$check('signing in again starts a new, empty account', $app($a2, $fire('ann', 0, '555'))[0] === 200 && $list($a2)[1]['plans'] === []);

// An app account and a web account of the same person that were never joined
$call('auth', ['action' => 'google', 'credential' => $goog('777')], 'cat');
$c = $phone(); $app($c, $fire('cat'));   // password sign-in: a second account
$check('two separate accounts', $n("SELECT COUNT(*) FROM users WHERE google_sub = '777' OR firebase_uid = 'cat'") === 2);
$app($c, $fire('cat', 0, '777'), true);   // Google linked meanwhile
$check('both go together', $n("SELECT COUNT(*) FROM users WHERE google_sub = '777' OR firebase_uid = 'cat'") === 0);

// From the web app
$call('auth', ['action' => 'google', 'credential' => $goog('888')], 'dan');
$d = $phone(); $app($d, $fire('dan', 0, '888')); $plan($d, 'd-one');
$check('web: not signed in: 401', $call('auth', ['action' => 'delete', 'credential' => $goog('888')])[0] === 401);
$check('web: another Google account: 403', $call('auth', ['action' => 'delete', 'credential' => $goog('999')], 'dan')[0] === 403);
$check('web: old confirmation: 401', $call('auth', ['action' => 'delete', 'credential' => $goog('888', 700)], 'dan')[0] === 401);
$check('web: without confirmation: 401', $call('auth', ['action' => 'delete'], 'dan')[0] === 401 && $n("SELECT COUNT(*) FROM users WHERE google_sub = '888'") === 1);
$check('web: delete, and it says there are apps too', $call('auth', ['action' => 'delete', 'credential' => $goog('888')], 'dan') === [200, ['ok' => true, 'app' => true]]);
$check('web: all gone, phone can not bring it back', $n("SELECT COUNT(*) FROM users WHERE google_sub = '888'") === 0 && $n("SELECT COUNT(*) FROM plans WHERE plan_id = 'd-one'") === 0 && $list($d)[0] === 401 && $app($d, $fire('dan', 0, '888'))[0] === 401);

// From the admin panel
$e = $phone(); $app($e, $fire('eva', 100)); $plan($e, 'e-one');
$check('admin: counts what was removed', AdminRepo::deleteWebUser($n("SELECT id FROM users WHERE firebase_uid = 'eva'")) === ['plans' => 1, 'notes' => 0]);
$check('admin: the phone can not bring it back', $app($e, $fire('eva', 100))[0] === 401);

$check('no id kept in the clear', $n("SELECT COUNT(*) FROM deleted_logins WHERE id IN ('ann', 'dan', 'eva')") === 0 && $n('SELECT COUNT(*) FROM deleted_logins') >= 4);
$log = (string) file_get_contents("$dir/log");
$check('the log names nobody and has no PHP errors', !str_contains($log, 'example.test') && !preg_match('/PHP (Warning|Fatal|Notice|Deprecated)| delete: /', $log) && str_contains($log, 'Account deletion: done'));
echo $fails ? "$fails failed\n" : "all passed\n";
exit($fails ? 1 : 0);
