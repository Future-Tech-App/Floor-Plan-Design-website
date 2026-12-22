<?php
declare(strict_types=1);

/**
 * GET /api/v1/version?platform=android|ios&version=3.0.2+32
 *
 * Returns the version-gate decision for an installed app build, plus the announcement set in
 * Admin → Site Settings when "Also show in the mobile apps" is on. The apps call this at launch.
 *
 * Response (200):
 * {
 *   "status": "ok" | "optional_update" | "update_required" | "blocked",
 *   "installed_version": "3.0.2+32",
 *   "minimum_version": "3.0.0",
 *   "optional_version": "3.0.2",
 *   "latest_version": "3.0.2",
 *   "message": "",
 *   "store_url": "https://...",
 *   "announcement": null | {"id": "1a2b3c4d", "text": "...", "link": "https://..." | ""},
 *   "checked_at": "2026-11-13T10:00:00+00:00"
 * }
 */
require dirname(__DIR__, 3) . '/src/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    header('Allow: GET');
    json_response(['error' => 'Method not allowed'], 405);
}

$platform = strtolower((string) ($_GET['platform'] ?? ''));
if (!in_array($platform, ['android', 'ios'], true)) {
    json_response(['error' => 'Query parameter "platform" must be "android" or "ios".'], 400);
}

// A literal "+" in a query string decodes to a space, so "3.0.2+32" arrives as "3.0.2 32".
// Accept both that and the properly encoded "3.0.2%2B32".
$version = str_replace(' ', '+', trim((string) ($_GET['version'] ?? '')));
if ($version === '' || strlen($version) > 32 || !preg_match('/^\d+(\.\d+){0,2}(\+\d+)?$/', $version)) {
    json_response(['error' => 'Query parameter "version" must look like 3.0.2 or 3.0.2+32.'], 400);
}

$settings = Repository::allSettings();
$decision = VersionGate::evaluate($version, $settings, $platform);

$site = site_context();
$storeUrl = $platform === 'ios' ? $site['ios_url'] : $site['android_url'];

$announcement = null;
if (($settings['announce_apps'] ?? '0') === '1' && $site['announcement'] !== null) {
    $announcement = $site['announcement'];
    if (str_starts_with($announcement['link'], '/')) {
        $announcement['link'] = $site['site_url'] . $announcement['link']; // apps need a full address
    }
}

json_response($decision + [
    'store_url'    => $storeUrl,
    'announcement' => $announcement,
    'checked_at'   => gmdate('c'),
]);
