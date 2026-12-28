<?php
declare(strict_types=1);

/**
 * Web app sign-in: Google directly, or email and Apple through Firebase (the apps' accounts). Passwords go
 * from the browser to Firebase and never come here.
 *
 * GET                                    → {"ok": true, "user": {...} | null, "google": bool}
 * POST {"action": "google", "credential": "<Google ID token>"} → {"ok": true, "user": {...}}
 * POST {"action": "firebase", "token": "<Firebase ID token>", "name": "..."} → {"ok": true, "user": {...}}
 * POST {"action": "signout"}             → {"ok": true}
 * POST {"action": "delete", "credential": "<new Google ID token>"} → {"ok": true, "app": bool}
 *   Deletes the signed-in account and everything saved under it. The token must be for the same Google
 *   account and at most 10 minutes old. With "token" instead: a Firebase token from a sign-in just made. "app": the person also used the phone apps.
 *
 * Same-origin only. The ID token is verified on the server (src/GoogleAuth.php).
 */
require dirname(__DIR__, 3) . '/src/bootstrap.php';

header('Cache-Control: no-store');

function auth_error(string $message, int $status): never
{
    json_response(['ok' => false, 'error' => $message], $status);
}

try {
    GroqClient::assertSameOrigin();
} catch (GroqException $e) {
    auth_error($e->getMessage(), $e->status);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET') {
    json_response(['ok' => true, 'user' => UserAuth::publicUser(UserAuth::current()), 'google' => GoogleAuth::configured()]);
}
if ($method !== 'POST') {
    header('Allow: GET, POST');
    auth_error('Method not allowed', 405);
}

$body = json_decode((string) file_get_contents('php://input', false, null, 0, 16384), true);
if (!is_array($body)) {
    auth_error('Send a JSON object.', 400);
}

$action = (string) ($body['action'] ?? '');
if ($action === 'signout') {
    UserAuth::logout();
    json_response(['ok' => true]);
}
if (!in_array($action, ['google', 'firebase', 'delete'], true)) {
    auth_error('Unknown action.', 400);
}
$token = is_string($body['token'] ?? null) ? $body['token'] : '';
$viaFirebase = $action === 'firebase' || ($action === 'delete' && $token !== '');
if ($viaFirebase && AppAccounts::webKey() === '') {
    auth_error('Email sign-in is not set up on this site yet.', 503);
}
if (!$viaFirebase && !GoogleAuth::configured()) {
    auth_error('Google sign-in is not set up on this site yet.', 503);
}

// Per-IP limit on sign-in attempts.
$ip = client_ip();
$pdo = Database::pdo();
$st = $pdo->prepare("SELECT COUNT(*) FROM api_hits WHERE bucket = 'auth' AND ip = :ip AND created_at >= datetime('now', '-1 hour')");
$st->execute(['ip' => $ip]);
if ((int) $st->fetchColumn() >= 60) {
    header('Retry-After: 600');
    auth_error('Too many sign-in attempts. Please try again later.', 429);
}
$pdo->prepare("INSERT INTO api_hits (ip, bucket) VALUES (:ip, 'auth')")->execute(['ip' => $ip]);

try {
    $claims = $viaFirebase ? AppAccounts::verify($token) : GoogleAuth::verify((string) ($body['credential'] ?? ''));
} catch (Throwable $e) {
    error_log('auth.php: ' . $e->getMessage());
    auth_error($viaFirebase ? 'The sign-in could not be confirmed. Please try again.' : 'Google sign-in could not be confirmed. Please try again.', 401);
}
if ($action === 'delete') {
    $st = $pdo->prepare('SELECT google_sub, firebase_uid FROM users WHERE id = :id');
    $st->execute(['id' => UserAuth::id() ?? 0]);
    $account = $st->fetch();
    if (!$account) {
        auth_error('Sign in first.', 401);
    }
    if (!hash_equals((string) $account[$viaFirebase ? 'firebase_uid' : 'google_sub'], (string) $claims['sub'])) {
        auth_error($viaFirebase ? 'Please confirm with the account you are signed in with here.' : 'Please choose the Google account you are signed in with here.', 403);
    }
    if (!AccountDeletion::isRecent($claims[$viaFirebase ? 'auth_time' : 'iat'] ?? null)) {
        auth_error('Please confirm it is you again.', 401);
    }
    try {
        AccountDeletion::byId((int) UserAuth::id());
    } catch (Throwable $e) {
        error_log('auth.php delete: ' . $e->getMessage());
        auth_error('The account could not be deleted. Please try again.', 500);
    }
    error_log('Account deletion: done from the web app.');
    UserAuth::logout();
    // With a Firebase token the browser removes the sign-in itself; with Google it can't.
    json_response(['ok' => true, 'app' => !$viaFirebase && (string) ($account['firebase_uid'] ?? '') !== '']);
}
if ($viaFirebase) {
    if (!filter_var($claims['email'] ?? '', FILTER_VALIDATE_EMAIL)) {
        auth_error('This account has no email address. Please sign in another way.', 422);
    }
    try {
        $user = UserAuth::loginWithFirebase($claims, is_string($body['name'] ?? null) ? $body['name'] : '');
    } catch (DomainException) {
        auth_error('This account was deleted. Sign in again to start a new one.', 401);
    } catch (Throwable $e) {
        error_log('auth.php firebase: ' . $e->getMessage());
        auth_error('The sign-in could not be saved. Please try again.', 500);
    }
    json_response(['ok' => true, 'user' => UserAuth::publicUser($user)]);
}
$user = UserAuth::loginWithGoogle($claims);
json_response(['ok' => true, 'user' => UserAuth::publicUser($user)]);
