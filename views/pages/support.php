<?php /** @var array $site */
$faqs = [
    'Getting started' => [
        ['Is Floor Plan Designer free?', 'Yes. All design tools are free to use. The web app has no ads. The Android and iOS apps show ads; buying Premium in the app removes them.'],
        ['Do I need an account?', 'In the web app, you can draw and use every calculator without one. To save plans and notes, create a free account or sign in with Apple, Google or your email. In the Android and iOS apps an account is optional: continue as a guest or sign in. Either way your plans are saved on your device. Sign in to keep a backup in your account and open them on your other devices. Some app versions also send a backup copy of guests\' plans to our server; see our privacy policy.'],
        ['Does it work offline?', 'The Android and iOS apps do: the editor, 3D preview, calculators and export work without internet. AI features, ads, signing in and backups need a connection. The web app needs internet.'],
        ['Can I use it on a computer?', 'Yes. Open floorplandesigner.app/app in any modern browser to draw, furnish, view in 3D and export — free and without ads. Sign in to save your plans to your account, so they open in any browser you sign in to. Exports are downloaded to your Downloads folder.'],
        ['Will my web plans appear on my phone?', 'Not yet: web plans are saved to your account and open in any browser you sign in to. The other way works: sign in to the app and the web app with the same account, with “Sync my plans” on in a newer version of the app, and your app plans appear under My Plans. Changes you make there are saved as a separate web copy.'],
        ['Can I start from a template?', 'Yes. Pick a one, two or three bedroom apartment template from the home screen and edit it like any other plan.'],
    ],
    'Editor' => [
        ['How do I change wall thickness?', 'Select a wall and adjust its thickness in the properties panel. New walls start at 15 cm.'],
        ['How do I add a door or window?', 'Choose a door or window from the library and drop it onto a wall — it snaps into place and cuts the opening for you.'],
        ['Which units are supported?', 'Feet, meters, centimetres, inches and millimetres. Switch between metric and imperial in Settings.'],
        ['Can I design more than one floor?', 'In the Android and iOS apps, yes: add floors from the floors menu; each floor has its own layers. The web app has one floor per plan.'],
    ],
    'Export & data' => [
        ['How do I export my plan?', 'Open the plan and choose Export. The web app makes PDF (A4), PNG, JPEG, SVG and DXF files for CAD programs, free and without signing in. In the apps, pick one of the formats shown.'],
        ['Where are my plans stored?', 'In the web app: in your account when you are signed in; otherwise only in the open tab. In the Android and iOS apps: on your device, and also in your account if you sign in and keep “Sync my plans” on (newer app versions). As a guest in the app, uninstalling it or clearing its data deletes your plans, so export anything you want to keep.'],
        ['How do I move plans to a new phone?', 'Sign in to the app on your old phone with “Sync my plans” on, then sign in with the same account on the new one. This needs a newer app version and works between two Android phones or between two iPhones. A PDF or image keeps a picture of the plan, but you can’t edit it.'],
    ],
    'Purchases' => [
        ['What does Premium include?', 'Premium removes the ads from the Android and iOS apps. It is available as a 1-day pass, monthly, 6-month, yearly or lifetime purchase.'],
        ['How do I restore a purchase?', 'Open Settings and tap Restore purchases while signed in to the same store account you bought with.'],
        ['How do I request a refund?', 'Refunds are handled by Google Play or Apple. Request one from your store\'s purchase history.'],
    ],
];
$total = array_sum(array_map('count', $faqs));
?>
<section class="page-banner">
    <?php $liveImg = 'interior/kitchen-wood.jpg'; $liveCubes = 3; $liveFloor = true; require ROOT_DIR . '/views/partials/live_bg.php'; ?>
    <div class="container page-banner-inner">
        <p class="kicker kicker-light">Help center</p>
        <h1>Support &amp; FAQ</h1>
        <p class="page-banner-lead"><?= $total ?> answers to common questions.</p>
        <label class="search">
            <span class="visually-hidden">Search the FAQ</span>
            <input type="search" id="faq-search" placeholder="Search questions, e.g. export, wall, refund…" autocomplete="off">
        </label>
        <nav class="crumbs" aria-label="Breadcrumb">
            <a href="<?= e(url('/')) ?>">Home</a><span aria-hidden="true">/</span><span aria-current="page">Support</span>
        </nav>
    </div>
</section>

<section class="section">
    <div class="container narrow" id="faq">
        <?php foreach ($faqs as $group => $items): ?>
            <div class="faq-group">
                <h2><?= e($group) ?></h2>
                <?php foreach ($items as [$q, $a]): ?>
                    <details class="faq-item">
                        <summary><?= e($q) ?></summary>
                        <p><?= e($a) ?></p>
                    </details>
                <?php endforeach; ?>
            </div>
        <?php endforeach; ?>
        <p id="faq-empty" class="muted" hidden>No matching questions. <a href="<?= e(url('/contact?subject=Support')) ?>">Ask us directly</a>.</p>
    </div>
</section>

<section class="section section-tint">
    <div class="container narrow center reveal">
        <p class="kicker">We're here to help</p>
        <h2>Still need help?</h2>
        <p class="lead">Send us a message and include your device and app version.</p>
        <div class="cta-row" style="justify-content:center">
            <a class="btn" href="<?= e(url('/contact?subject=Support')) ?>">Contact support</a>
            <a class="btn btn-ghost" href="<?= e(url('/contact?subject=Bug%20report')) ?>">Report a bug</a>
        </div>
    </div>
</section>
