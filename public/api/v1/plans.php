<?php
declare(strict_types=1);

/**
 * /api/v1/plans.php — save, delete and (web app only) download plans.
 *
 * Android/iOS apps: each phone sends a random client id (32–64 hex characters) that it keeps
 * private. Only a hash of it is stored, and only that device can update or delete its plans.
 * If someone is signed in on the phone (/api/v1/app-auth.php), its plans belong to that account
 * instead: the account's other phones with the same app list, download, change and delete the same
 * plans. Rules in src/PlanSync.php.
 *
 * Web app (source "web"): the user must be signed in (Sign in with Google, /api/v1/auth.php).
 * Plans are stored under the account, not the browser, so the same plans appear in every
 * browser the user signs in to and show with their email in Admin → Saved Plans.
 *
 * POST save:   {"client": "<hex>", "source": "web|android|ios", "plan": {... id, name, ...}, "base": <version>|null}
 *   → {"ok": true, "id", "version"}. "base" (signed-in phones) is the version the phone last saw, null for
 *   a plan it believes is new. Changed or deleted elsewhere since: 412 {"ok": false, "conflict": true,
 *   "version": <current>} or {..., "deleted": true}, and nothing is stored. Without the key the last save wins.
 * POST delete: {"client": "<hex>", "source": "web|android|ios", "delete": "<plan id>"}
 * POST list (signed-in phones, else 401): {"client": "<hex>", "source": "android|ios", "list": true}
 *   → {"ok": true, "plans": [{"id", "name", "version", "updatedAt": <ms>, "source", "format": "native|legacy"}], "deleted": [{"id"}]}
 * POST one:    {"client": "<hex>", "source": "android|ios", "get": "<plan id>"} → {"ok": true, "version", "plan": {...}} or 404
 * GET  list:   ?list=1        → {"ok": true, "plans": [{"id", "name", "modifiedAt"}]}   (web, signed in)
 * GET  one:    ?id=<plan id>  → {"ok": true, "plan": {...}}                              (web, signed in)
 * GET  phone list: ?phone=1   → {"ok": true, "plans": [{"id", "name", "source", "version", "floors", "rooms", "modifiedAt"}]}
 * GET  phone plan: ?phone=android|ios&id=<plan id> → {"ok": true, "version", "plan": {... as the app sent it}}
 *   (web, signed in: the same account's plans from the apps, read only)
 * Reply:  {"ok": true, ...}  or  {"ok": false, "error": "..."}
 */
require dirname(__DIR__, 3) . '/src/bootstrap.php';

function plans_error(string $message, int $status): never
{
    json_response(['ok' => false, 'error' => $message], $status);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'POST' && $method !== 'GET') {
    header('Allow: GET, POST');
    plans_error('Method not allowed', 405);
}

// Browsers must be same-origin; the mobile apps send no Origin header.
try {
    GroqClient::assertSameOrigin();
} catch (GroqException $e) {
    plans_error($e->getMessage(), $e->status);
}

$userId = UserAuth::id();

// Download (web app, signed-in user's own plans only).
if ($method === 'GET') {
    header('Cache-Control: no-store');
    if ($userId === null) {
        plans_error('Sign in to see your plans.', 401);
    }
    $owner = PlanStore::userOwner($userId);
    $planId = is_string($_GET['id'] ?? '') ? (string) ($_GET['id'] ?? '') : '';
    if (isset($_GET['phone'])) {
        if ($planId === '') {
            json_response(['ok' => true, 'plans' => PlanSync::webList($userId)]);
        }
        $found = in_array($_GET['phone'], PlanSync::SOURCES, true) ? PlanSync::get($userId, $_GET['phone'], $planId) : null;
        if ($found === null) {
            plans_error('Plan not found.', 404);
        }
        header('Content-Type: application/json; charset=utf-8');
        echo '{"ok":true,"version":' . $found[0] . ',"plan":' . $found[1] . '}';
        exit;
    }
    if ($planId !== '') {
        $plan = PlanStore::findForOwner($owner, $planId);
        $plan === null ? plans_error('Plan not found.', 404) : json_response(['ok' => true, 'plan' => $plan]);
    }
    json_response(['ok' => true, 'plans' => PlanStore::listForOwner($owner)]);
}

if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > PlanStore::MAX_BYTES + 4096) {
    plans_error('This plan is too large to back up (2 MB maximum).', 413);
}
$raw = (string) file_get_contents('php://input', false, null, 0, PlanStore::MAX_BYTES + 4097);
if (strlen($raw) > PlanStore::MAX_BYTES + 4096) {
    plans_error('This plan is too large to back up (2 MB maximum).', 413);
}
$body = json_decode($raw, true);
if (!is_array($body)) {
    plans_error('Send a JSON object.', 400);
}

$client = (string) ($body['client'] ?? '');
if (!preg_match('/^[a-f0-9]{32,64}$/', $client)) {
    plans_error('Missing or invalid client id.', 400);
}
$source = (string) ($body['source'] ?? '');
$isWeb = $source === 'web' || ($source === '' && isset($body['plan']));
if ($source === '' && isset($body['delete'])) {
    // Installed iPhone apps don't say what they are when they delete: use what the phone signed in as.
    $source = PlanSync::sourceOf(PlanStore::ownerHash($client)) ?? '';
}
if (!isset(PlanStore::SOURCES[$source])) {
    $source = 'web';
}
if ($isWeb && $userId === null) {
    plans_error('Sign in to save your plans.', 401);
}
$owner = $isWeb ? PlanStore::userOwner((int) $userId) : PlanStore::ownerHash($client);

$ip = client_ip();
$pdo = Database::pdo();

// List or download the account's plans on a signed-in phone. The account comes only from the
// phone's own link, never from the request.
if (isset($body['list']) || isset($body['get'])) {
    header('Cache-Control: no-store');
    if (!in_array($source, PlanSync::SOURCES, true)) {
        plans_error('Lists and downloads by POST are for the mobile apps.', 400);
    }
    $st = $pdo->prepare("SELECT COUNT(*) FROM api_hits WHERE bucket = 'plans-read' AND ip = :ip AND created_at >= datetime('now', '-1 hour')");
    $st->execute(['ip' => $ip]);
    if ((int) $st->fetchColumn() >= (int) config('plans_read_rate_per_hour', 3000)) {
        header('Retry-After: 600');
        plans_error('Too many requests from this network. Please try again later.', 429);
    }
    $pdo->prepare("INSERT INTO api_hits (ip, bucket) VALUES (:ip, 'plans-read')")->execute(['ip' => $ip]);
    $account = PlanSync::account($owner, $source);
    if ($account === null) {
        plans_error('Sign in to see your plans.', 401);
    }
    if (!isset($body['get'])) {
        json_response(['ok' => true] + PlanSync::list($account, $source));
    }
    $planId = is_string($body['get']) ? $body['get'] : '';
    if (!preg_match('/^[A-Za-z0-9_.:-]{1,80}$/', $planId)) {
        plans_error('Invalid plan id.', 400);
    }
    $found = PlanSync::get($account, $source, $planId);
    if ($found === null) {
        plans_error('Plan not found.', 404);
    }
    // Sent as stored: decoding it here would change empty objects and whole-number decimals.
    header('Content-Type: application/json; charset=utf-8');
    echo '{"ok":true,"version":' . $found[0] . ',"plan":' . $found[1] . '}';
    exit;
}

// Per-IP write limit.
$st = $pdo->prepare("SELECT COUNT(*) FROM api_hits WHERE bucket = 'plans' AND ip = :ip AND created_at >= datetime('now', '-1 hour')");
$st->execute(['ip' => $ip]);
if ((int) $st->fetchColumn() >= (int) config('plans_rate_per_hour', 600)) {
    header('Retry-After: 600');
    plans_error('Too many saves from this network. Please try again later.', 429);
}
$pdo->prepare("INSERT INTO api_hits (ip, bucket) VALUES (:ip, 'plans')")->execute(['ip' => $ip]);
if (random_int(1, 50) === 1) {
    $pdo->exec("DELETE FROM api_hits WHERE created_at < datetime('now', '-1 day')");
}

// The account a phone is signed in to; null for guests and for the web app.
$account = !$isWeb && in_array($source, PlanSync::SOURCES, true) ? PlanSync::account($owner, $source) : null;

// Delete.
if (isset($body['delete'])) {
    $planId = (string) $body['delete'];
    if (!preg_match('/^[A-Za-z0-9_.:-]{1,80}$/', $planId)) {
        plans_error('Invalid plan id.', 400);
    }
    json_response(['ok' => true, 'deleted' => $account === null
        ? PlanStore::deleteForOwner($owner, $planId)
        : PlanSync::delete($account, $source, $planId)]);
}

// Save.
$plan = $body['plan'] ?? null;
if (!is_array($plan)) {
    plans_error('Missing plan.', 400);
}
$planId = (string) ($plan['id'] ?? '');
if (!preg_match('/^[A-Za-z0-9_.:-]{1,80}$/', $planId)) {
    plans_error('The plan needs an id.', 400);
}
if (!isset($plan['walls']) && !isset($plan['floors'])) {
    plans_error('This does not look like a floor plan.', 422);
}
$base = array_key_exists('base', $body) ? $body['base'] : false;
if (!$isWeb && $base !== false && $base !== null && (!is_int($base) || $base < 1)) {
    plans_error('"base" must be a version number or null.', 400);
}
if ($isWeb && !PlanStore::exists($owner, $planId) && PlanStore::countForOwner($owner) >= PlanStore::MAX_PER_OWNER) {
    plans_error('Your account has reached the limit of ' . PlanStore::MAX_PER_OWNER . ' saved plans.', 409);
}

// Encoded from objects, so that {} stays {} and 1.0 stays 1.0 for the app that reads it back.
$json = PlanSync::encode(json_decode($raw)->plan);
if ($json === false || strlen($json) > PlanStore::MAX_BYTES) {
    plans_error('This plan is too large to back up (2 MB maximum).', 413);
}

try {
    [$status, $reply] = $isWeb
        ? [200, ['ok' => true, 'id' => PlanStore::save($owner, $planId, $source, $plan, $json, $userId)]]
        : PlanSync::save($owner, $account, $source, $planId, $plan, $json, $base);
} catch (Throwable $e) {
    error_log('plans.php: ' . $e->getMessage());
    plans_error('The plan could not be saved. Please try again.', 500);
}
json_response($reply, $status);
