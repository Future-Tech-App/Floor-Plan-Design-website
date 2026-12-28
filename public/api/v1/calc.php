<?php
declare(strict_types=1);

/**
 * /api/v1/calc.php — works out calculator results for the web app: live results while typing, and
 * the results shown in a visitor's history (which is kept in their browser as inputs only).
 * Nothing sent here is stored.
 *
 * POST {"calc": "<id>", "entries": [{"<input>": "<value>", …}, …]}   (1–30 entries)
 * → {"ok": true, "results": [{"ok": bool, "rows": [{label, value, unit}], "note": "…", "typed": "Length 4 m · …"}]}
 */
require dirname(__DIR__, 3) . '/src/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    header('Allow: POST');
    json_response(['ok' => false, 'error' => 'Method not allowed'], 405);
}
try {
    GroqClient::assertSameOrigin();
} catch (GroqException $e) {
    json_response(['ok' => false, 'error' => $e->getMessage()], $e->status);
}
$body = json_decode((string) file_get_contents('php://input', false, null, 0, 65536), true);
$calc = is_array($body) && is_string($body['calc'] ?? null) ? Calculators::find($body['calc']) : null;
$entries = is_array($body) ? ($body['entries'] ?? null) : null;
if ($calc === null || !is_array($entries) || !array_is_list($entries) || count($entries) < 1 || count($entries) > 30) {
    json_response(['ok' => false, 'error' => 'Send a calculator id and 1 to 30 entries.'], 400);
}

$out = [];
foreach ($entries as $entry) {
    $query = ['calc' => '1'];
    foreach (is_array($entry) ? $entry : [] as $k => $v) {
        if (is_string($k) && is_scalar($v)) {
            $query[$k] = (string) $v;
        }
    }
    $r = Calculators::compute($calc, $query);
    $typed = [];
    foreach ($calc['inputs'] as $in) {
        $v = (string) ($r['values'][$in['name']] ?? '');
        if ($v === '' || !Calculators::isVisible($in, $r['values'])) {
            continue;
        }
        if (!empty($in['options'])) {
            $typed[] = (string) ($in['options'][$v] ?? $v);
            continue;
        }
        $unit = (string) ($in['unit'] ?? '');
        foreach ($calc['inputs'] as $o) {
            if (!empty($in['unit_from']) && $o['name'] === $in['unit_from']) {
                $sel = (string) ($r['values'][$o['name']] ?? '');
                $unit = (string) ($o['options'][$sel] ?? $sel);
            }
        }
        $typed[] = trim($in['label'] . ' ' . $v . ' ' . $unit);
    }
    $out[] = [
        'ok'    => !$r['errors'] && (bool) $r['rows'],
        'rows'  => array_map(static fn (array $row): array => ['label' => $row['label'], 'value' => (string) $row['value'], 'unit' => (string) ($row['unit'] ?? '')], $r['rows']),
        'note'  => (string) ($r['note'] ?? ''),
        'typed' => implode(' · ', $typed),
    ];
}
json_response(['ok' => true, 'results' => $out]);
