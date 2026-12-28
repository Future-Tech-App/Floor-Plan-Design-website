<?php /** AI Floor Plan (Android: AiFloorPlanScreen.kt). The browser posts the description to /api/v1/generate-plan.php (PHP builds the layout). */
$headLead = 'Houses · Offices · Schools · Any building';
$headBottom = '<div class="brief" aria-hidden="true"><div class="brief-note"><i class="bp-loop" style="--d:0;width:78%"></i><i class="bp-loop" style="--d:1"></i><i class="bp-loop" style="--d:2;width:64%"></i><i class="bp-loop" style="--d:3;width:86%"></i></div>'
    . '<div class="brief-spark bp-loop">' . icon('sparkles') . '</div>'
    . '<svg class="brief-plan" viewBox="0 0 140 84">';
foreach (['M3 3H137', 'M137 3V81', 'M137 81H3', 'M3 81V3', 'M65 3V48', 'M3 48H97', 'M97 48V81', 'M65 30H137'] as $i => $d) {
    $headBottom .= '<path class="bp-loop" pathLength="1" style="--d:' . $i . '" d="' . $d . '"/>';
}
$headBottom .= '</svg></div>';
require ROOT_DIR . '/views/app/_head.php';
$presets = [
    ['3 Marla House', 'home', '3 marla house with drawing room, 2 bedrooms, kitchen and bathroom'],
    ['5 Marla House', 'home', '5 marla house with drawing room, 3 bedrooms, kitchen, dining and 2 bathrooms'],
    ['10 Marla House', 'home', '10 marla double storey house with lounge, drawing room, 4 bedrooms, kitchen, dining and garage'],
    ['1 Kanal House', 'home', '1 kanal house with lounge, drawing room, 5 bedrooms, kitchen, dining, study and 2 car garage'],
    ['Studio', 'chair', 'Studio apartment with studio room, kitchen and bathroom'],
    ['Office', 'monitor', 'Office floor with reception, 4 offices, meeting room and bathroom'],
    ['Apartment', 'layers', 'Apartment with lounge, kitchen, 2 bedrooms, bathroom and balcony'],
    ['10 Floor Plaza', 'layers', '10 floor plaza. Ground floor: 6 shops, lobby. 1st floor: 8 offices, reception'],
];
$how = [
    ['note', 'Describe it', 'Type the size, floors and rooms you want, or tap a quick preset.'],
    ['layers', 'We read your brief', 'Your words are parsed into a plot size, floors and a room list.'],
    ['sparkles', 'Rooms are laid out', 'Each floor is arranged with walls, doors and windows automatically.'],
    ['image', 'Preview and edit', 'Check the floors, then open the plan in the editor to fine-tune it.'],
];
$ideas = [
    ['Living Room', 'living-light.jpg', 'Bright living room with a large window, a 3-seat sofa, coffee table and reading corner'],
    ['Kitchen', 'kitchen-wood.jpg', 'Kitchen with wood cabinets, an island with stools, fridge, stove and double sink'],
    ['Dining Room', 'dining-green.jpg', 'Dining room for 6 with a wooden table next to the kitchen and a window'],
    ['Lounge', 'sofa-green.jpg', 'Cosy lounge with a sofa, armchair, TV wall and a small study corner'],
];
?>
<div class="page-body" data-ai-generator data-endpoint="<?= e(url('/api/v1/generate-plan.php')) ?>">
    <div class="a-container">
        <div class="calc-layout ai-layout">
            <form class="panel brief-card pop" id="ai-form" style="--i:0">
                <div class="brief-head"><h2><label for="ai-desc">Describe your building</label></h2><button type="button" class="text-btn" id="ai-clear" hidden>Clear</button></div>
                <div class="field">
                    <textarea id="ai-desc" name="description" rows="4" maxlength="2000" required placeholder="Describe the building in your own words, e.g. “5 marla house with drawing room, 3 bedrooms and a kitchen”."></textarea>
                    <p class="hint"><span id="ai-count">0</span> / 2000</p>
                </div>
                <h3>Quick presets</h3>
                <div class="presets">
                    <?php foreach ($presets as [$label, $ic, $text]): ?><button type="button" class="preset" aria-pressed="false" data-example="<?= e($text) ?>"><?= icon($ic) ?><?= e($label) ?></button><?php endforeach; ?>
                </div>
                <button type="submit" class="btn go-btn" id="ai-go"><?= icon('sparkles') ?><span>Generate Floor Plan</span></button>
                <p class="ai-status" id="ai-status" role="status" aria-live="polite" hidden></p>
            </form>
            <aside class="panel pop" style="--i:1">
                <h2>How it works</h2>
                <ol class="steps">
                    <?php foreach ($how as [$ic, $t, $d]): ?><li><span><?= icon($ic) ?></span><div><strong><?= e($t) ?></strong><p><?= e($d) ?></p></div></li><?php endforeach; ?>
                </ol>
            </aside>
        </div>

        <section id="ai-results" hidden style="margin-top:26px">
            <span class="label">Your Floor Plan</span>
            <p class="ai-summary" id="ai-summary"></p>
            <div class="notice" id="ai-local" hidden><?= icon('help') ?><div>The AI service wasn't available, so this layout was made by our built-in layout engine. You can still edit it, or try again later.</div></div>
            <div class="grid grid-3" id="ai-floors" style="margin-top:22px"></div>
            <div class="form-actions" style="justify-content:center;margin-top:30px">
                <button type="button" class="btn" id="ai-save-all"><?= icon('download') ?> Save all floors to My Plans</button>
                <button type="button" class="btn btn-outline" id="ai-again">Generate another version</button>
            </div>
        </section>

        <section class="home-sec" aria-labelledby="h-ideas">
            <div class="home-title"><h2 id="h-ideas">Ideas for every room</h2></div>
            <div class="ideas">
                <?php foreach ($ideas as [$name, $img, $prompt]): ?>
                    <a class="img-card" href="<?= e(url('/app/ai') . '?d=' . rawurlencode($prompt)) ?>"><img src="<?= e(url('/assets/img/interior/' . $img)) ?>" alt="" loading="lazy"><span class="ic-info"><h3><?= e($name) ?></h3></span></a>
                <?php endforeach; ?>
            </div>
        </section>
    </div>
</div>
<script src="<?= e(asset('/assets/app/ai.js')) ?>" defer></script>
