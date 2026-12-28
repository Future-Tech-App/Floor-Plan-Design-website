<?php /** AI Analyzer (Android: AiAnalyzerScreen.kt). The browser shrinks the photo and posts it to /api/v1/analyze-plan.php. */
$pageTitle = 'AI Floor Plan Analyzer';
$headLead = 'Turn a photo of a plan into rooms you can edit';
// The sample plan in the header: [x, y, width, height, colour]. A light scans it and the rooms behind it light up.
$sample = [[0, 0, 80, 55, '#64b5f6'], [80, 0, 60, 55, '#ffb74d'], [140, 0, 60, 38, '#4dd0e1'], [0, 55, 110, 45, '#81c784'], [110, 55, 30, 45, '#f06292'], [140, 38, 60, 62, '#ba68c8']];
$lines = $found = '';
foreach ($sample as [$x, $y, $w, $h, $c]) {
    [$cx, $cy] = [$x + $w / 2, $y + $h / 2];
    $lines .= "<rect x=\"$x\" y=\"$y\" width=\"$w\" height=\"$h\"/>";
    $found .= "<rect x=\"$x\" y=\"$y\" width=\"$w\" height=\"$h\" fill=\"$c\" fill-opacity=\".55\"/><circle cx=\"$cx\" cy=\"$cy\" r=\"7\" fill=\"#fff\"/><circle cx=\"$cx\" cy=\"$cy\" r=\"5.8\" fill=\"#1e6ff0\"/>"
        . '<path d="M' . ($cx - 2.6) . " {$cy}l2 2.2 3.5-4.2\" fill=\"none\" stroke=\"#fff\" stroke-width=\"1.4\" stroke-linecap=\"round\"/>";
}
$headBottom = '<div class="scan-art" aria-hidden="true"><svg class="scan-found bp-loop" viewBox="-2 -2 204 104" preserveAspectRatio="none">' . $found . '</svg>'
    . '<svg viewBox="-2 -2 204 104" preserveAspectRatio="none" fill="none" stroke="#37474f" stroke-width="2">' . $lines . '</svg><i class="scan-light bp-loop"></i></div>';
require ROOT_DIR . '/views/app/_head.php';
$can = [
    ['search', '#e53935', 'Room analysis', 'Finds and names each room on your image.'],
    ['layers', '#c96500', 'Colour coding', 'Every room type gets its own colour.'],
    ['ruler', '#a07800', 'Sizes and areas', 'Reads the measurements, or estimates them from the drawing.'],
    ['calculator', '#2f8a34', 'Detailed stats', 'Counts rooms and walls, with the total area.'],
    ['pencil', '#1976d2', 'Editable plan', 'Opens in the editor and in 3D.'],
    ['shield', '#6a55d0', 'Not stored', 'Your image is sent to our server and our AI provider only to analyse it. It is not stored.'],
];
?>
<div class="page-body" data-ai-analyzer data-endpoint="<?= e(url('/api/v1/analyze-plan.php')) ?>">
    <div class="a-container">
        <div class="calc-layout ai-layout">
            <div class="panel pop" style="--i:0">
                <div class="ai-photo" id="ai-photo">
                    <label class="ai-drop" id="ai-drop" for="ai-file">
                        <i class="vf bp-loop" style="--x:-1;--y:-1"></i><i class="vf bp-loop" style="--x:1;--y:-1"></i><i class="vf bp-loop" style="--x:-1;--y:1"></i><i class="vf bp-loop" style="--x:1;--y:1"></i>
                        <span id="ai-drop-empty"><b class="bp-loop"><?= icon('image') ?></b><strong>Upload a floor plan</strong><small>JPG, PNG or WebP · A clear, top-down drawing works best</small></span>
                        <img id="ai-preview" alt="Selected floor plan" hidden>
                    </label>
                    <button type="button" class="ai-remove" id="ai-clear" aria-label="Remove image" title="Remove image" hidden><?= icon('x') ?></button>
                </div>
                <input type="file" id="ai-file" accept="image/jpeg,image/png,image/webp" class="visually-hidden" aria-label="Choose a floor plan image">
                <input type="file" id="ai-camera" accept="image/*" capture="environment" class="visually-hidden" tabindex="-1" aria-hidden="true">
                <div class="ai-sources">
                    <button type="button" data-pick-file><?= icon('image') ?> Choose image</button>
                    <button type="button" data-pick-camera><svg viewBox="0 0 24 24" class="icon" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2Z"/><circle cx="12" cy="13" r="4"/></svg> Camera</button>
                </div>
                <p class="ai-status" id="ai-status" role="status" aria-live="polite" hidden></p>
                <button type="button" class="btn go-btn" id="ai-analyze" hidden><?= icon('sparkles') ?><span>Analyze Plan</span></button>
            </div>
            <aside class="panel pop" style="--i:1">
                <h2>What it can do</h2>
                <ul class="steps">
                    <?php foreach ($can as [$ic, $c, $t, $d]): ?><li><span style="color:<?= $c ?>;background:color-mix(in srgb, <?= $c ?> 13%, #fff)"><?= icon($ic) ?></span><div><strong><?= e($t) ?></strong><p><?= e($d) ?></p></div></li><?php endforeach; ?>
                </ul>
            </aside>
        </div>

        <section id="ai-results" hidden style="margin-top:22px" aria-labelledby="ai-found">
            <div class="panel">
                <div class="ai-done"><span><?= icon('check') ?></span><div><h2 id="ai-found" tabindex="-1"></h2><p id="ai-line"></p></div></div>
                <div class="ai-result-grid">
                    <div class="ai-shot"><div class="ai-annot" id="ai-annot"></div></div>
                    <div>
                        <div class="ai-rooms-chips" id="ai-chips"></div>
                        <p id="ai-text"></p>
                        <div class="ai-open-row">
                            <button type="button" class="btn" id="ai-open"><?= icon('pencil') ?> Open in editor</button>
                            <button type="button" class="btn btn-outline" id="ai-3d"><?= icon('cube') ?> 3D View</button>
                        </div>
                    </div>
                </div>
            </div>
            <div class="panel" style="margin-top:14px">
                <h2>Rooms and sizes</h2>
                <div class="ai-table-wrap" id="ai-rooms"></div>
            </div>
        </section>
    </div>
</div>
<script src="<?= e(asset('/assets/app/ai.js')) ?>" defer></script>
