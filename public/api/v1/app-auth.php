<?php
declare(strict_types=1);

/**
 * /api/v1/app-auth.php — tells the site who is signed in on an Android/iOS phone.
 *
 * POST sign-in:  {"client": "<hex>", "source": "android|ios", "token": "<Firebase ID token>", "name": "..."}
 * POST sign-out: {"client": "<hex>", "source": "android|ios", "signout": true}
 * POST delete:   {"client": "<hex>", "source": "android|ios", "token": "<Firebase ID token>", "delete": true}
 *   Deletes the token's account and everything saved under it, on every phone and the web. Needs a
 *   sign-in within the last 10 minutes, else 401 with "reauth": true. {"ok": true, "deleted": true}, also
 *   when it is already gone.
 *   The app deletes the Firebase user itself afterwards.
 * A phone still signed in to a deleted account gets 401 with "reauth": true until its user signs in again.
 * Reply: {"ok": true}  or  {"ok": false, "error": "..."}
 *
 * "client" is the private id the phone also uses for /api/v1/plans.php and notes.php.
 */
require dirname(__DIR__, 3) . '/src/bootstrap.php';

header('Cache-Control: no-store');

function app_auth_error(string $message, int $status): never
{
    json_response(['ok' => false, 'error' => $message], $status);
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    header('Allow: POST');
    app_auth_error('Method not allowed', 405);
}
try {
    GroqClient::assertSameOrigin();
} catch (GroqException $e) {
    app_auth_error($e->getMessage(), $e->status);
}

$body = json_decode((string) file_get_contents('php://input', false, null, 0, 16384), true);
$body = is_array($body) ? $body : [];
$text = static fn (string $key): string => is_string($body[$key] ?? null) ? $body[$key] : '';
if (!preg_match('/^[a-f0-9]{32,64}$/', $text('client'))) {
    app_auth_error('Missing or invalid client id.', 400);
}
if (!in_array($text('source'), ['android', 'ios'], true)) {
    app_auth_error('Unknown source.', 400);
}
$owner = PlanStore::ownerHash($text('client'));

if (($body['signout'] ?? false) === true) {
    AppAccounts::signOut($owner);
    json_response(['ok' => true]);
}
if ($text('token') === '') {
    app_auth_error('Missing token.', 400);
}

// Per-IP limit. Phones on one mobile network can share an address, so it is generous.
$ip = client_ip();
$pdo = Database::pdo();
$st = $pdo->prepare("SELECT COUNT(*) FROM api_hits WHERE bucket = 'app-auth' AND ip = :ip AND created_at >= datetime('now', '-1 hour')");
$st->execute(['ip' => $ip]);
if ((int) $st->fetchColumn() >= 300) {
    header('Retry-After: 600');
    app_auth_error('Too many sign-in attempts. Please try again later.', 429);
}
$pdo->prepare("INSERT INTO api_hits (ip, bucket) VALUES (:ip, 'app-auth')")->execute(['ip' => $ip]);

try {
    $claims = AppAccounts::verify($text('token'));
} catch (Throwable $e) {
    error_log('app-auth.php: ' . $e->getMessage());
    app_auth_error('The sign-in could not be confirmed.', 401);
}
if (!filter_var($claims['email'] ?? '', FILTER_VALIDATE_EMAIL)) {
    app_auth_error('Guests have no account to save.', 422);
}
if (($body['delete'] ?? false) === true) {
    if (!AccountDeletion::isRecent($claims['auth_time'] ?? null)) {
        json_response(['ok' => false, 'error' => 'Please sign in again to delete your account.', 'reauth' => true], 401);
    }
    try {
        AccountDeletion::fromApp($claims);
    } catch (Throwable $e) {
        error_log('app-auth.php delete: ' . $e->getMessage());
        app_auth_error('The account could not be deleted. Please try again.', 500);
    }
    // The apps wait for "deleted": an older version of this file answers a plain sign-in here.
    json_response(['ok' => true, 'deleted' => true]);
}
try {
    AppAccounts::signIn($owner, $text('source'), $claims, $text('name'));
} catch (DomainException) {
    json_response(['ok' => false, 'error' => 'This account was deleted. Sign in again to start a new one.', 'reauth' => true], 401);
} catch (Throwable $e) {
    error_log('app-auth.php: ' . $e->getMessage());
    app_auth_error('The sign-in could not be saved. Please try again.', 500);
}
json_response(['ok' => true]);
