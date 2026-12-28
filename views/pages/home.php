<?php /** @var array $site */
$highlights = [
    ['pencil', 'Draw & design', 'Walls, rooms, doors and windows in a few taps.'],
    ['cube', 'Live 3D preview', 'Walk around your plan before anything is built.'],
    ['calculator', 'Material estimates', 'Bricks, concrete, paint and tiles, priced locally.'],
];
$services = [   // icon, title, text, photo (public/assets/img, free Unsplash photos)
    ['pencil', 'Floor plan editor', 'Straight, freehand and room tools, six door swings, windows, stairs and columns — with snapping and undo.', 'tools/draw.jpg'],
    ['chair', 'Furniture library', 'Beds, sofas, kitchens, bathrooms, electrical, HVAC, garden and pool items to furnish every room.', 'interior/sofa-green.jpg'],
    ['cube', '3D visualization', 'Isometric 3D with textured floors, lighting, wall openings and walk mode.', 'tools/3d.jpg'],
    ['sparkles', 'AI floor plans', 'Describe a house or office and get a complete layout — or let AI read a photo of an existing plan.', 'tools/ai.jpg'],
    ['calculator', 'Construction calculator', 'Estimate bricks, blocks, concrete, plaster, paint, steel, tiles and labor costs.', 'tools/construction.jpg'],
    ['download', 'Print & CAD export', 'Print-ready PDFs with measurements and a scale bar, images, and SVG or DXF files from the web app.', 'tools/export.jpg'],
];
$gallery = [
    ['1bed', '1bed-1.jpg', 'One-bedroom apartment', '1 Bedroom'],
    ['2bed', '2bed-1.jpg', 'Two-bedroom apartment', '2 Bedrooms'],
    ['3bed', '3bed-2.jpg', 'Three-bedroom apartment', '3 Bedrooms'],
    ['1bed', '1bed-2.jpg', 'Compact one-bedroom', '1 Bedroom'],
    ['2bed', '2bed-2.jpg', 'Family two-bedroom', '2 Bedrooms'],
    ['3bed', '3bed-1.jpg', 'Spacious three-bedroom', '3 Bedrooms'],
];
$steps = [
    ['Start a project', 'Begin from scratch or pick a 1, 2 or 3 bedroom template.', 'tools/plans.jpg'],
    ['Draw & furnish', 'Sketch walls, snap in doors and windows, drop in furniture.', 'interior/dining-green.jpg'],
    ['Check it in 3D', 'Rotate and walk through the model to feel the space.', 'interior/kitchen-wood.jpg'],
    ['Export & share', 'Save a PDF or image and send it to anyone.', 'tools/analyzer.jpg'],
];
$faqs = [
    ['Is Floor Plan Designer free?', 'Yes. The web app is free with no ads. The mobile apps are free too; Premium removes their ads.'],
    ['Do I need to install anything?', 'No. Open the web app in Chrome, Edge, Safari or Firefox. Android and iOS apps are available if you prefer.'],
    ['Can I print my plans?', 'Yes. The web app exports a print-ready A4 PDF with measurements and a scale bar.'],
];
?>
<section class="hero">
    <?php $liveImg = ''; $liveCubes = 0; $liveFloor = false; require ROOT_DIR . '/views/partials/live_bg.php'; ?>
    <div class="container hero-grid">
        <div class="hero-copy reveal">
            <a class="hero-pill" href="<?= e(url('/app/ai')) ?>"><span>New</span>AI floor plan generator<?= icon('arrow') ?></a>
            <h1>Plan, design &amp; visualize <span class="accent-text hero-underline">your dream home</span></h1>
            <p class="hero-lead">Draw accurate floor plans, furnish every room, walk through it in 3D and export professional plans — in your browser or on your phone.</p>
            <div class="hero-actions">
                <a class="btn btn-primary btn-lg" href="<?= e(url('/app')) ?>">Start designing free <?= icon('arrow') ?></a>
                <a class="btn btn-outline-light btn-lg" href="<?= e(url('/features')) ?>">Explore features</a>
            </div>
            <div class="hero-meta">
                <span class="hero-platforms" aria-label="Available on web, Android and iOS">
                    <span title="Web"><?= icon('monitor') ?></span><span title="Android"><?= icon('device') ?></span><span title="iOS"><svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.4 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7c1.3 0 2.1-1.1 2.8-2.3.9-1.3 1.3-2.6 1.3-2.7 0 0-2.5-1-2.5-3.6ZM14.1 5.8c.6-.8 1.1-1.9 1-3-.9 0-2.1.6-2.7 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2.1-.5 2.7-1.3Z"/></svg></span>
                </span>
                <ul class="hero-trust">
                    <li><?= icon('check') ?>Free to start</li>
                    <li><?= icon('check') ?>40+ languages</li>
                    <li><?= icon('check') ?>No install needed</li>
                </ul>
            </div>
        </div>
        <div class="hero-visual reveal" aria-hidden="true">
            <div class="hero-window">
                <div class="hw-bar">
                    <span class="hw-dots"><i></i><i></i><i></i></span>
                    <span class="hw-title"><?= icon('home') ?>My dream home</span>
                    <span class="hw-tabs"><b>2D</b><b class="is-on">3D</b></span>
                </div>
                <div class="hw-body">
                    <div class="hero-render"><img src="<?= e(url('/assets/img/gallery/3bed-2.jpg')) ?>" alt="" width="1000" height="560"></div>
                    <div class="hero-3d" data-hero-3d data-furniture="<?= e(asset('/assets/app/furniture3d.js')) ?>"></div>
                    <p class="hero-3d-hint"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/></svg>Drag to rotate</p>
                </div>
            </div>
            <div class="hero-float hero-float-area"><span class="hf-ic"><?= icon('ruler') ?></span><span><small>Floor area</small><strong>74.1 m²</strong><em>5 rooms · 1 floor</em></span></div>
            <div class="hero-float hero-float-saved"><span class="hf-ok"><?= icon('check') ?></span><span><strong>Plan saved</strong><small>to your account</small></span></div>
            <div class="hero-phone"><?php $phoneClass = 'phone-tilted'; require ROOT_DIR . '/views/partials/phone_mockup.php'; ?></div>
        </div>
    </div>
</section>

<section class="highlights">
    <div class="container highlights-grid">
        <?php foreach ($highlights as $i => [$ic, $name, $text]): ?>
            <article class="highlight-card reveal<?= $i === 1 ? ' is-featured' : '' ?>">
                <span class="highlight-icon"><?= icon($ic) ?></span>
                <div>
                    <h3><?= e($name) ?></h3>
                    <p><?= e($text) ?></p>
                </div>
            </article>
        <?php endforeach; ?>
    </div>
</section>

<section class="section about">
    <div class="container about-grid">
        <div class="about-media reveal">
            <img class="about-main" src="<?= e(url('/assets/img/gallery/2bed-1.jpg')) ?>" alt="Furnished two-bedroom floor plan" loading="lazy" width="1000" height="1000">
            <img class="about-inset" src="<?= e(url('/assets/img/editor.jpg')) ?>" alt="Floor plan editor on a phone" loading="lazy">
            <div class="about-badge"><strong>40+</strong><span>languages supported</span></div>
        </div>
        <div class="about-copy reveal">
            <p class="kicker">About the app</p>
            <h2>Professional floor plans, <span class="accent-text">without the learning curve</span></h2>
            <p class="lead">Floor Plan Designer puts architect-grade tools in a simple, touch-friendly app. Whether you're planning a renovation, furnishing a new apartment or sketching a building for a client, you can go from idea to printable plan in minutes.</p>
            <ul class="check-list">
                <li><?= icon('check') ?>Accurate measurements in metric or imperial units</li>
                <li><?= icon('check') ?>Multi-floor buildings with layers in the phone apps</li>
                <li><?= icon('check') ?>Plans saved to your free account — open them on any computer</li>
            </ul>
            <div class="about-actions">
                <a class="btn btn-primary" href="<?= e(url('/features')) ?>">See all features</a>
                <a class="link-arrow" href="<?= e(url('/support')) ?>">How it works <?= icon('arrow') ?></a>
            </div>
        </div>
    </div>
</section>

<section class="section section-tint" id="services">
    <div class="container">
        <div class="section-head reveal">
            <p class="kicker">What you can do</p>
            <h2>Everything you need to plan a space</h2>
            <p class="muted">From the first wall to a print-ready PDF — one app, every step.</p>
        </div>
        <div class="service-grid">
            <?php foreach ($services as [$ic, $name, $text, $photo]): ?>
                <article class="service-card has-photo reveal">
                    <div class="card-photo"><img src="<?= e(url('/assets/img/' . $photo)) ?>" alt="" loading="lazy" width="760" height="520"></div>
                    <span class="service-icon"><?= icon($ic) ?></span>
                    <h3><?= e($name) ?></h3>
                    <p><?= e($text) ?></p>
                    <a class="link-arrow" href="<?= e(url('/features')) ?>">Learn more <?= icon('arrow') ?></a>
                </article>
            <?php endforeach; ?>
        </div>
    </div>
</section>

<section class="stats-band">
    <?php $liveImg = 'gallery/2bed-2.jpg'; $liveCubes = 2; $liveFloor = false; require ROOT_DIR . '/views/partials/live_bg.php'; ?>
    <div class="container stats-grid">
        <div class="stat"><strong data-count="9" data-suffix="+">9+</strong><span>Design &amp; measuring tools</span></div>
        <div class="stat"><strong data-count="40" data-suffix="+">40+</strong><span>Languages</span></div>
        <div class="stat"><strong data-count="680" data-suffix="+">680+</strong><span>Furniture pictures &amp; symbols</span></div>
        <div class="stat"><strong data-count="3">3</strong><span>Platforms: Web, Android, iOS</span></div>
    </div>
</section>

<section class="section" id="gallery">
    <div class="container">
        <div class="section-head section-head-row reveal">
            <div>
                <p class="kicker">Plan gallery</p>
                <h2>Start from a ready-made layout</h2>
            </div>
            <div class="filters" role="tablist" aria-label="Filter plans">
                <button type="button" class="filter is-active" data-filter="all" role="tab" aria-selected="true">All</button>
                <button type="button" class="filter" data-filter="1bed" role="tab" aria-selected="false">1 Bedroom</button>
                <button type="button" class="filter" data-filter="2bed" role="tab" aria-selected="false">2 Bedrooms</button>
                <button type="button" class="filter" data-filter="3bed" role="tab" aria-selected="false">3 Bedrooms</button>
            </div>
        </div>
        <div class="gallery-grid">
            <?php foreach ($gallery as [$cat, $img, $name, $label]): ?>
                <a class="gallery-item reveal" data-cat="<?= e($cat) ?>" href="<?= e(url('/app')) ?>">
                    <img src="<?= e(url('/assets/img/gallery/' . $img)) ?>" alt="<?= e($name) ?> floor plan" loading="lazy" width="1000" height="1000">
                    <span class="gallery-overlay">
                        <span class="gallery-tag"><?= e($label) ?></span>
                        <strong><?= e($name) ?></strong>
                        <span class="gallery-cta">Open in the app <?= icon('arrow') ?></span>
                    </span>
                </a>
            <?php endforeach; ?>
        </div>
    </div>
</section>

<section class="section section-tint">
    <div class="container">
        <div class="section-head reveal">
            <p class="kicker">How it works</p>
            <h2>From idea to finished plan in four steps</h2>
        </div>
        <ol class="process">
            <?php foreach ($steps as $i => [$name, $text, $photo]): ?>
                <li class="process-step has-photo reveal">
                    <div class="card-photo"><img src="<?= e(url('/assets/img/' . $photo)) ?>" alt="" loading="lazy" width="760" height="520"></div>
                    <span class="process-num"><?= sprintf('%02d', $i + 1) ?></span>
                    <h3><?= e($name) ?></h3>
                    <p><?= e($text) ?></p>
                </li>
            <?php endforeach; ?>
        </ol>
    </div>
</section>

<section class="section platforms">
    <div class="container platforms-grid">
        <div class="reveal">
            <p class="kicker">Available everywhere</p>
            <h2>Design on any screen</h2>
            <p class="lead">Use the full app in your browser on a computer or tablet, or install it on your phone to design on site — even offline.</p>
            <div class="platform-cards">
                <a class="platform-card" href="<?= e(url('/app')) ?>">
                    <?= icon('monitor') ?>
                    <span><strong>Web app</strong><small>Free · no ads · no install</small></span>
                </a>
                <?php if ($site['android_url']): ?>
                <a class="platform-card" href="<?= e($site['android_url']) ?>" target="_blank" rel="noopener">
                    <?= icon('device') ?>
                    <span><strong>Android</strong><small>Get it on Google Play</small></span>
                </a>
                <?php endif; ?>
                <a class="platform-card" href="<?= e($site['ios_url'] ?: url('/download')) ?>"<?= $site['ios_url'] ? ' target="_blank" rel="noopener"' : '' ?>>
                    <?= icon('device') ?>
                    <span><strong>iPhone &amp; iPad</strong><small>Get it on the App Store</small></span>
                </a>
            </div>
        </div>
        <div class="faq-teaser reveal">
            <h3>Quick answers</h3>
            <?php foreach ($faqs as [$q, $a]): ?>
                <details class="faq-item">
                    <summary><?= e($q) ?></summary>
                    <p><?= e($a) ?></p>
                </details>
            <?php endforeach; ?>
            <a class="link-arrow" href="<?= e(url('/support')) ?>">All questions &amp; answers <?= icon('arrow') ?></a>
        </div>
    </div>
</section>

<?php /* Live 3D house in the hero (public/assets/js/hero3d.js); three.js is shared with the web app's 3D view. */ ?>
<script type="importmap"><?= json_encode(['imports' => ['three' => url('/assets/app/vendor/three/three.module.min.js'), 'three/addons/' => url('/assets/app/vendor/three/')]], JSON_UNESCAPED_SLASHES) ?></script>
<script type="module" src="<?= e(asset('/assets/js/hero3d.js')) ?>"></script>
