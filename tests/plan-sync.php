<?php
declare(strict_types=1);

/**
 * End-to-end test of plans that follow an app account between phones (src/PlanSync.php).
 * Starts its own server on a temporary database; nothing else is touched.  Run: php tests/plan-sync.php
 */
$db = sys_get_temp_dir() . '/fpd-sync-' . bin2hex(random_bytes(6)) . '.sqlite';
putenv('FPD_DB_PATH=' . $db);
$root = dirname(__DIR__);
require $root . '/src/bootstrap.php';
if ((string) config('db_path') !== $db) {
    exit("config/local.php sets its own db_path; not testing on it.\n");
}

// A database from before this feature, to check the upgrade: two linked phones with copies of one plan.
$old = new PDO('sqlite:' . $db);
$old->exec("CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, google_sub TEXT NOT NULL UNIQUE, email TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', picture TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), last_login_at TEXT);
  CREATE TABLE plans (id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, plan_id TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'web', name TEXT NOT NULL DEFAULT '', data TEXT NOT NULL,
    size INTEGER NOT NULL DEFAULT 0, floors INTEGER NOT NULL DEFAULT 1, rooms INTEGER NOT NULL DEFAULT 0, walls INTEGER NOT NULL DEFAULT 0, items INTEGER NOT NULL DEFAULT 0, area_m2 REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), user_id INTEGER, UNIQUE (owner, plan_id));
  INSERT INTO users (id, google_sub, email) VALUES (7, 'firebase:olga', 'olga@example.test');
  INSERT INTO plans (owner, plan_id, source, name, data, updated_at, user_id) VALUES
    ('phone1', 'o1', 'android', 'Older', '{\"id\":\"o1\",\"floors\":[{\"walls\":[],\"metadata\":[]}]}', '2026-01-01 00:00:00', 7),
    ('phone2', 'o1', 'android', 'Newer', '{\"id\":\"o1\",\"scale\":1,\"floors\":[{\"walls\":[],\"metadata\":[]}]}', '2026-02-01 00:00:00', 7),
    ('phone2', 'o2', 'android', 'Flutter', '{\"id\":\"o2\",\"floors\":[{\"elements\":[]}]}', '2026-01-05 00:00:00', 7),
    ('guest', 'g', 'android', 'Guest', '{\"id\":\"g\",\"floors\":[]}', '2026-01-01 00:00:00', NULL),
    ('webkey', 'w', 'web', 'Web', '{\"id\":\"w\",\"walls\":[]}', '2026-01-01 00:00:00', 7)");
$old = null;

$probe = stream_socket_server('tcp://127.0.0.1:0');
$addr = stream_socket_get_name($probe, false);
fclose($probe);
$log = $db . '.log';
$server = proc_open([PHP_BINARY, '-S', $addr, '-t', $root . '/public', $root . '/public/index.php'], [1 => ['file', $log, 'w'], 2 => ['file', $log, 'a']], $pipes);
register_shutdown_function(static function () use ($server, $db, $log): void {
    proc_terminate($server);
    array_map(static fn (string $f) => is_file($f) && unlink($f), [$db, "$db-wal", "$db-shm", $log, substr($db, 0, -7) . '-before-plan-sync.sqlite']);
});
for ($i = 0; $i < 50 && !@stream_socket_client('tcp://' . $addr); $i++) {
    usleep(100000);
}

$fails = 0;
$raw = '';
function call(array $body): array
{
    global $addr, $raw;
    $c = curl_init("http://$addr/api/v1/plans.php");
    curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_POSTFIELDS => isset($body['raw']) ? $body['raw'] : json_encode($body)]);
    $raw = (string) curl_exec($c);
    return [curl_getinfo($c, CURLINFO_RESPONSE_CODE), json_decode($raw, true)];
}
function check(string $what, bool $ok): void
{
    global $fails, $raw;
    echo $ok ? "ok    $what\n" : "FAIL  $what   (last reply: " . substr($raw, 0, 200) . ")\n";
    $fails += $ok ? 0 : 1;
}
$phone = static fn (): string => bin2hex(random_bytes(16));
$sign = static fn (string $client, string $uid, string $source = 'android', array $more = []): int =>
    AppAccounts::signIn(PlanStore::ownerHash($client), $source, ['sub' => $uid, 'email' => "$uid@example.test"] + $more);
$plan = static fn (string $id, string $name = 'Plan'): array => ['id' => $id, 'name' => $name, 'floors' => [['walls' => []]]];
// $base: a version, null for "new", or 'old app' for a request without the key
$save = static fn (string $client, string $id, string $name, int|string|null $base = 'old app', string $source = 'android'): array =>
    call(['client' => $client, 'source' => $source, 'plan' => $plan($id, $name)] + ($base === 'old app' ? [] : ['base' => $base]));
$list = static fn (string $client, string $source = 'android'): array => call(['client' => $client, 'source' => $source, 'list' => true]);
$get = static fn (string $client, string $id, string $source = 'android'): array => call(['client' => $client, 'source' => $source, 'get' => $id]);
$del = static fn (string $client, string $id, string $source = 'android'): array => call(['client' => $client, 'source' => $source, 'delete' => $id]);
$ids = static fn (array $r, string $k = 'plans'): array => array_column($r[1][$k] ?? [], 'id');
$names = static function (array $r): array { $n = array_column($r[1]['plans'] ?? [], 'name'); sort($n); return $n; };
$rows = static fn (string $where): int => (int) Database::pdo()->query("SELECT COUNT(*) FROM plans WHERE $where")->fetchColumn();

// ---- upgrade
$o = $phone();
check('upgrade: the account from before is found', $sign($o, 'olga2', 'android') > 7);
Database::pdo()->exec("UPDATE app_devices SET user_id = 7 WHERE owner = '" . PlanStore::ownerHash($o) . "'");
$r = $list($o);
check('upgrade: linked rows moved, one per plan, newest kept', $names($r) === ['Flutter', 'Newer'] && array_unique(array_column($r[1]['plans'], 'version')) === [1]);
check('upgrade: formats', array_column($r[1]['plans'], 'format', 'id') === ['o1' => 'native', 'o2' => 'legacy']);
$copy = new PDO('sqlite:' . substr($db, 0, -7) . '-before-plan-sync.sqlite');
check('upgrade: a copy of the old database was made first', (int) $copy->query('SELECT COUNT(*) FROM plans')->fetchColumn() === 5 && !in_array('version', array_column($copy->query('PRAGMA table_info(plans)')->fetchAll(PDO::FETCH_ASSOC), 'name'), true));
$copy = null;
check('upgrade: guest and web rows untouched', $rows("owner = 'guest' AND user_id IS NULL") === 1 && $rows("owner = 'webkey' AND source = 'web'") === 1);
$get($o, 'o1');
check('upgrade: empty objects are {} again', str_contains($raw, '"metadata":{}'));
$r = call(['raw' => '{"client":"' . $o . '","source":"android","base":null,"plan":{"id":"o1","scale":1.0,"floors":[{"walls":[],"metadata":{}}]}}']);
check('upgrade: a plan the phone already has is no conflict', $r[0] === 200 && $r[1]['version'] === 1);

// ---- guests
[$a, $b, $c, $g] = [$phone(), $phone(), $phone(), $phone()];
check('guest: list and get are 401', $list($g)[0] === 401 && $get($g, 'p1')[0] === 401);
check('guest: last save wins', $save($g, 'g1', 'One')[0] === 200 && $save($g, 'g1', 'Two')[0] === 200 && $rows("plan_id = 'g1' AND name = 'Two' AND user_id IS NULL") === 1);
check('guest: delete as before', $del($g, 'g1')[1] === ['ok' => true, 'deleted' => true] && $rows("plan_id = 'g1'") === 0);

// ---- one account, two phones
$ann = $sign($a, 'ann'); $sign($b, 'ann'); $sign($c, 'carl');
$json = '{"id":"p1","name":"Haus Ü","updatedAtEpochMs":1798000000000,"unit":"METERS","floors":[{"id":"f0","rooms":[{"metadata":{},"corners":[{"x":0.0,"y":400.5}],"floorColorArgb":4294967295}],"openings":[],"layers":null}]}';
$r = call(['raw' => '{"client":"' . $a . '","source":"android","base":null,"plan":' . $json . '}']);
check('new plan is version 1', $r[0] === 200 && $r[1]['version'] === 1);
$p = $list($b)[1]['plans'][0] ?? [];
check('phone B lists it', ($p['id'] ?? '') === 'p1' && $p['name'] === 'Haus Ü' && $p['version'] === 1 && $p['source'] === 'android' && $p['format'] === 'native' && abs($p['updatedAt'] - time() * 1000) < 10000);
$get($b, 'p1');
check('phone B gets it exactly as sent', $raw === '{"ok":true,"version":1,"plan":' . $json . '}');
check('another account: 404 and not listed', $get($c, 'p1')[0] === 404 && $ids($list($c)) === []);
check('same phone, other source: 401', $list($a, 'ios')[0] === 401);
check('web can not list by POST', $list($a, 'web')[0] === 401);
check('bad ids and bases: 400', $get($b, "x' OR 1=1")[0] === 400 && call(['client' => $b, 'source' => 'android', 'get' => ['p1']])[0] === 400 && $save($b, 'p1', 'x', 0)[0] === 400 && $save($b, 'p1', 'x', 'two')[0] === 400);

check('B changes version 1: becomes 2', $save($b, 'p1', 'From B', 1)[1]['version'] === 2);
$r = $save($a, 'p1', 'From A', 1);
check('A changes version 1 too: 412, nothing overwritten', $r[0] === 412 && $r[1]['conflict'] === true && $r[1]['version'] === 2 && $get($a, 'p1')[1]['plan']['name'] === 'From B');
check('believes it is new: 412', $save($a, 'p1', 'From A', null)[0] === 412);
$r = $save($a, 'p1', 'From B', 1);
check('identical content: 200 with the current version', $r[0] === 200 && $r[1]['version'] === 2);
check('old app without base: last save wins', $save($a, 'p1', 'Old app')[1]['version'] === 3 && $get($b, 'p1')[1]['plan']['name'] === 'Old app');

check('another account can not delete it', $del($c, 'p1')[0] === 200 && $ids($list($a)) === ['p1']);
check('delete on B: gone for A and listed as deleted', $del($b, 'p1')[1] === ['ok' => true, 'deleted' => true] && $ids($list($a)) === [] && $list($a)[1]['deleted'] === [['id' => 'p1']] && $get($a, 'p1')[0] === 404);
check('deleting twice is fine', $del($a, 'p1')[0] === 200);
$r = $save($a, 'p1', 'Late change', 3);
check('a change to it: 412 deleted, not revived', $r[0] === 412 && $r[1]['deleted'] === true && $r[1]['conflict'] === true && $ids($list($a)) === []);
check('kept on purpose: stored, version goes on', $save($a, 'p1', 'Kept', null)[1]['version'] === 4 && $list($b)[1]['deleted'] === []);
$del($a, 'p1');
check('old app after a delete: stored, version goes on', $save($b, 'p1', 'Old app again')[1]['version'] === 5);
Database::pdo()->exec("DELETE FROM plans WHERE plan_id = 'p1'");   // as the admin panel does
check('removed by an admin: numbers are not used twice', $save($a, 'p1', 'Back', 5)[1]['version'] === 6);

// ---- two people on one phone
$save($a, 'mine', "Ann's", null);
AppAccounts::signOut(PlanStore::ownerHash($a));
check('signed out: 401', $list($a)[0] === 401);
check('signed out: a delete leaves the account alone', $del($a, 'mine')[0] === 200 && in_array('mine', $ids($list($b)), true));
$sign($a, 'carl');
check("B does not see A's plans", $ids($list($a)) === [] && $get($a, 'mine')[0] === 404);
check("B deleting A's plan: 200, A keeps it", $del($a, 'mine')[0] === 200 && in_array('mine', $ids($list($b)), true));
$save($a, 'mine', "Carl's", null);
check('the same id in both accounts stays apart', $get($c, 'mine')[1]['plan']['name'] === "Carl's" && $get($b, 'mine')[1]['plan']['name'] === "Ann's");

// ---- guest plans join at sign-in
$d = $phone();
$save($d, 'guest-new', 'From guest'); $save($d, 'mine', 'Different'); $save($d, 'p1', 'Back');
$before = count($list($b)[1]['plans']);
$sign($d, 'ann'); $sign($d, 'ann');
$r = $list($b);
$extra = array_values(array_filter($r[1]['plans'], static fn (array $x): bool => $x['name'] === 'Different'));
check('new one joins, different one gets a new id, identical one is not doubled', count($r[1]['plans']) === $before + 2 && in_array('guest-new', $ids($r), true) && count($extra) === 1 && $extra[0]['id'] !== 'mine');
check('its JSON has the new id', $get($b, $extra[0]['id'])[1]['plan']['id'] === $extra[0]['id'] && $get($b, 'mine')[1]['plan']['name'] === "Ann's");
check('nothing stays under the phone', $rows("owner = '" . PlanStore::ownerHash($d) . "'") === 0);

// ---- iOS
[$i1, $i2] = [$phone(), $phone()];
$sign($i1, 'ann', 'ios'); $sign($i2, 'ann', 'ios');
$save($i1, 'i1', 'iPhone', null, 'ios');
check('iOS and Android stay apart', $ids($list($i2, 'ios')) === ['i1'] && !in_array('i1', $ids($list($b)), true));

// Installed iPhone apps (and the old Flutter app) send deletes without "source"
check('delete without source, signed in: the account plan goes', call(['client' => $i1, 'delete' => 'i1'])[1] === ['ok' => true, 'deleted' => true]
    && $ids($list($i2, 'ios')) === [] && $list($i2, 'ios')[1]['deleted'] === [['id' => 'i1']]);
$save($g, 'g2', 'Guest', 'old app', 'ios');
check('delete without source, guest: as before', call(['client' => $g, 'delete' => 'g2'])[1] === ['ok' => true, 'deleted' => true]);
check('delete without source, plan not there: still 200', call(['client' => $i1, 'delete' => 'nope'])[1] === ['ok' => true, 'deleted' => false]);

// ---- two accounts of one person
$google = ['firebase' => ['identities' => ['google.com' => ['12345']]]];
$w = $phone(); $to = $sign($w, 'web-side', 'android', $google);
$save($w, 'both', 'Web side', null);
$e = $phone(); $sign($e, 'erin');
$save($e, 'both', 'App side', null); $save($e, 'm1', 'x', null); $del($e, 'm1');
$sign($e, 'erin', 'android', $google);
check('merged: both plans kept, deletion remembered', $names($list($e)) === ['App side', 'Web side'] && $ids($list($e), 'deleted') === ['m1'] && PlanSync::account(PlanStore::ownerHash($e), 'android') === $to);

// ---- limits
$l = $phone(); $l2 = $phone(); $lim = $sign($l, 'lim'); $sign($l2, 'lim');
$ins = Database::pdo()->prepare("INSERT INTO plans (owner, plan_id, source, data, user_id) VALUES (:o, :p, 'android', '{}', :u)");
Database::pdo()->beginTransaction();
for ($i = 0; $i < 300; $i++) { $ins->execute(['o' => PlanSync::accountKey($lim, 'android'), 'p' => "n$i", 'u' => $lim]); }
Database::pdo()->commit();
check('300 counts the account, not the phone', $save($l2, 'one-more', 'x', null)[0] === 409);
check('a stored plan can still change when full', $save($l2, 'n5', 'x', 1)[0] === 200);
$del($l, 'n6');
check('a delete frees a place at once', $save($l2, 'one-more', 'x', null)[0] === 200);
$x = $phone(); $save($x, 'over', 'Guest'); $sign($x, 'lim');
check('joining a full account keeps every plan', count($list($x)[1]['plans']) === 301 && $save($x, 'another', 'x', null)[0] === 409);

// ---- admin panel and web app
$row = array_values(array_filter(PlanStore::search(1, 500, 'android', "Ann's")['items'], static fn (array $x): bool => $x['name'] === "Ann's"))[0] ?? [];
check('admin panel still shows source and user', ($row['source'] ?? '') === 'android' && $row['user_email'] === 'ann@example.test');
check("web app plans of the same person are not mixed in", PlanStore::listForOwner(PlanStore::userOwner($ann)) === []);

// The web app's own saving is as it was
$token = bin2hex(random_bytes(32));
Database::pdo()->prepare("INSERT INTO user_sessions (user_id, token_hash, expires_at) VALUES (:u, :h, datetime('now', '+1 hour'))")->execute(['u' => $ann, 'h' => hash('sha256', $token)]);
$webCall = static function (?array $body, string $query = '') use ($addr, $token): array {
    $h = "Content-Type: application/json\r\nCookie: fpd_user=$token";
    $r = file_get_contents("http://$addr/api/v1/plans.php$query", false, stream_context_create(['http' => ['method' => $body ? 'POST' : 'GET', 'header' => $h, 'content' => $body ? json_encode($body) : '', 'ignore_errors' => true]]));
    return (array) json_decode((string) $r, true);
};
$webPlan = ['client' => $phone(), 'source' => 'web', 'plan' => ['id' => 'web1', 'name' => 'Web', 'walls' => []]];
check('web app: save, change, list, get, delete', ($webCall($webPlan)['ok'] ?? false) && ($webCall(array_replace_recursive($webPlan, ['plan' => ['name' => 'Web 2']]))['ok'] ?? false)
    && array_column($webCall(null, '?list=1')['plans'], 'name') === ['Web 2'] && $webCall(null, '?id=web1')['plan']['name'] === 'Web 2'
    && $webCall(['client' => $phone(), 'source' => 'web', 'delete' => 'web1'])['deleted'] === true && $webCall(null, '?list=1')['plans'] === []);
check('web app plans are not on the phones', !in_array('web1', $ids($list($b)), true));

// ---- phone plans in the web app: the same Google account, read only
$cookie = static function (int $user): string {
    $t = bin2hex(random_bytes(32));
    Database::pdo()->prepare("INSERT INTO user_sessions (user_id, token_hash, expires_at) VALUES (:u, :h, datetime('now', '+1 hour'))")->execute(['u' => $user, 'h' => hash('sha256', $t)]);
    return $t;
};
$web = static function (string $query, ?string $t = null, ?array $post = null) use ($addr): array {
    global $raw;
    $c = curl_init("http://$addr/api/v1/plans.php$query");
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_HTTPHEADER => array_merge(['Content-Type: application/json'], $t ? ["Cookie: fpd_user=$t"] : [])]
        + ($post ? [CURLOPT_POST => true, CURLOPT_POSTFIELDS => json_encode($post)] : []));
    $raw = (string) curl_exec($c);
    return [curl_getinfo($c, CURLINFO_RESPONSE_CODE), json_decode($raw, true)];
};
$google = static fn (string $id): array => ['firebase' => ['identities' => ['google.com' => [$id]]]];
Database::pdo()->exec("INSERT INTO users (google_sub, email) VALUES ('5551', 'gina@example.test'), ('5552', 'hugo@example.test')"); // signed in on the website first
[$gina, $hugo] = Database::pdo()->query("SELECT id FROM users WHERE google_sub IN ('5551', '5552') ORDER BY google_sub")->fetchAll(PDO::FETCH_COLUMN);
$g1 = $phone(); $g2 = $phone(); $h1 = $phone();
$sign($g1, 'gina-uid', 'android', $google('5551')); $sign($g2, 'gina-uid', 'ios', $google('5551')); $sign($h1, 'hugo-uid', 'android', $google('5552'));
$save($g1, 'home', 'Home', null); $save($g2, 'loft', 'Loft', null, 'ios'); $save($h1, 'secret', 'Secret', null);
$ginaWeb = $cookie((int) $gina);
$r = $web('?phone=1', $ginaWeb);
$found = array_column($r[1]['plans'] ?? [], 'source', 'id'); ksort($found);
check('web: own plans of both apps, nobody else\'s', $r[0] === 200 && $found === ['home' => 'android', 'loft' => 'ios']);
$r = $web('?phone=android&id=home', $ginaWeb);
check('web: one plan with its version', $r[0] === 200 && $r[1]['version'] === 1 && $r[1]['plan']['name'] === 'Home');
check('web: another account\'s plan is 404', $web('?phone=android&id=secret', $ginaWeb)[0] === 404);
check('web: wrong app or odd values are 404', $web('?phone=ios&id=home', $ginaWeb)[0] === 404 && $web('?phone=web&id=home', $ginaWeb)[0] === 404 && $web('?phone[]=android&id=home', $ginaWeb)[0] === 404);
check('web: signed out is 401', $web('?phone=1')[0] === 401 && $web('?phone=android&id=home')[0] === 401);
$web('', $ginaWeb, ['client' => $phone(), 'source' => 'web', 'delete' => 'home']);
$web('', $ginaWeb, ['client' => $phone(), 'source' => 'android', 'delete' => 'home']);
$web('', $ginaWeb, ['client' => $phone(), 'source' => 'web', 'plan' => ['id' => 'home', 'name' => 'Web copy', 'walls' => []]]);
check('web: the phone\'s plan can\'t be changed or deleted from there', $get($g1, 'home')[1]['plan']['name'] === 'Home' && $get($g1, 'home')[1]['version'] === 1);
check('web: a password account with the same email is someone else', (static function () use ($phone, $sign, $save, $web, $ginaWeb): bool {
    $p = $phone(); $sign($p, 'pw-uid', 'android', ['email' => 'gina@example.test']); $save($p, 'pw-plan', 'Not hers', null);
    return !in_array('pw-plan', array_column($web('?phone=1', $ginaWeb)[1]['plans'], 'id'), true);
})());

Database::pdo()->exec("INSERT INTO api_hits (ip, bucket) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 3000) SELECT '127.0.0.1', 'plans-read' FROM n");
check('too many lists: 429, saving still works', $list($b)[0] === 429 && $save($b, 'p9', 'x', null)[0] === 200);
check('no PHP errors', !preg_match('/PHP (Warning|Fatal|Notice|Deprecated)|plans\.php:/', (string) file_get_contents($log)));
echo $fails ? "$fails failed\n" : "all passed\n";
exit($fails ? 1 : 0);
