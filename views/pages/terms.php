<?php /** @var array $site */ ?>
<?php
$bannerTitle  = 'Terms of Use';
$bannerImage  = 'interior/banner-plan.jpg';
$bannerKicker = 'Legal';
$bannerLead   = 'Last updated: December 26, 2026';
require ROOT_DIR . '/views/partials/page_banner.php';
$mail = '<a href="mailto:' . e($site['support_email']) . '">' . e($site['support_email']) . '</a>';
?>

<section class="section">
    <div class="container narrow prose">
        <p>These terms apply when you use <?= e($site['name']) ?>: the Android and iOS apps (“the apps”), the web app at <a href="<?= e(url('/app')) ?>">/app</a> and this website (together “the service”). By using the service you agree to them. If you don't agree, please don't use it. Our <a href="<?= e(url('/privacy-policy')) ?>">Privacy Policy</a> explains how we handle your information.</p>

        <h2>1. Who can use the service</h2>
        <p>You must be at least 13 years old, or older if the law where you live requires it. If you are under the age of majority, a parent or guardian must agree to these terms for you.</p>

        <h2>2. Licence</h2>
        <p>We give you a personal, non-exclusive, non-transferable licence to use the service on devices you own or control, subject to these terms and the rules of the store you downloaded the app from. The service itself, including its software, design, name, symbols and templates, belongs to us or our licensors.</p>

        <h2>3. Your account</h2>
        <p>An account is optional in the apps and needed to save in the web app. Please give correct details, keep your password safe and tell us if you think someone else is using your account. You are responsible for what happens in your account. You can ask us to delete it at any time, as described in the <a href="<?= e(url('/privacy-policy')) ?>#delete-account">Privacy Policy</a>.</p>

        <h2>4. Your floor plans and notes</h2>
        <p>What you create belongs to you. You allow us to store, copy, transfer and display it only as needed to run, secure, support and improve the service. Make sure you have the right to use anything you upload, such as a photo of someone else's plan.</p>

        <h2>5. Saving and syncing</h2>
        <ul>
            <li>Plans and notes are saved on our server when you are online. Without a connection, changes stay on your device until they can be sent.</li>
            <li>Apps that support syncing show the plans in your account on your other devices with the same kind of app. Deleting a plan there deletes it from your account and from those devices.</li>
            <li>There is a limit on how many plans we store, currently 300 per account or guest device for each kind of app and for the web app. Plans above the limit are not saved online.</li>
            <li>Saving online is a convenience and not a guaranteed backup. <strong>Keep your own copies of important plans</strong>, for example by exporting them.</li>
        </ul>

        <h2>6. Not professional advice</h2>
        <p>Plans, measurements, 3D views, material and cost estimates and calculator results are for planning and visualisation only. They are not architectural, engineering, construction, legal or financial advice. Before you buy materials, build or sign anything, have dimensions, structure, costs and building rules checked by a qualified professional.</p>

        <h2>7. AI features</h2>
        <p>AI results can be wrong or incomplete, and similar requests can give other people similar results. Check everything before you rely on it. What you type or upload is sent to an AI provider, so don't submit confidential information or content you have no right to use. We may limit how often AI features can be used.</p>

        <h2>8. Premium</h2>
        <ul>
            <li>Premium is sold in the apps, currently as a 1 Day Pass, Monthly, 6 Months, Yearly or Lifetime plan. The app shows what is available to you, with the price, before you pay. The web app is free.</li>
            <li>Google Play or the Apple App Store takes the payment, and its terms apply.</li>
            <li><strong>Monthly, 6 Months and Yearly renew automatically</strong> until you cancel. Cancel in your store account at least 24 hours before the current period ends. You keep Premium until the end of the period you paid for.</li>
            <li>The 1 Day Pass and Lifetime are single payments and don't renew. Lifetime lasts for as long as we offer the app.</li>
            <li>The store handles refunds under its own rules. This doesn't affect rights the law gives you.</li>
            <li>If you change phones, use Restore in the app with the store account you bought with. Purchases from one store can't be moved to the other.</li>
        </ul>

        <h2>9. Fair use</h2>
        <p>Please don't:</p>
        <ul>
            <li>break the law or other people's rights with the service, or submit unlawful or harmful content;</li>
            <li>try to get into other people's accounts or data, or disrupt, overload or get around the limits of the service;</li>
            <li>copy, resell or reverse engineer the service, except where the law allows it.</li>
        </ul>

        <h2>10. Ads and other companies' services</h2>
        <p>The free apps show ads. The service also relies on other companies, such as Google, Apple and AI providers, and may link to other websites. We are not responsible for their products, content or terms.</p>

        <h2>11. Updates and availability</h2>
        <p>We may change, add or remove features, and may require a minimum app version, for example to fix a security problem. We try to keep the service running but can't promise that it will always be available or free of errors.</p>

        <h2>12. Ending use</h2>
        <p>You can stop using the service at any time. Deleting the app does not cancel a subscription; cancel it in your store account. We may limit or close an account that seriously or repeatedly breaks these terms or puts the service or other people at risk. Where we reasonably can, we will tell you first.</p>

        <h2>13. Warranties and liability</h2>
        <p>The service is provided “as is” and “as available”, without warranties of any kind, as far as the law allows. To the same extent, we are not liable for indirect or consequential damage, lost profits, lost data, or costs that result from relying on plans, measurements, estimates or AI results.</p>
        <p>Nothing in these terms limits liability that can't be limited by law, or the rights you have as a consumer where you live.</p>

        <h2>14. If you use the iOS app</h2>
        <p>These terms are between you and us, not Apple. Apple is not responsible for the app, its support, or claims about it. Apple and its subsidiaries may enforce these terms against you as a third-party beneficiary.</p>

        <h2>15. Changes to these terms</h2>
        <p>We may update these terms. The date at the top shows the latest version. If a change is important, we will tell you on this website or in the apps. If you keep using the service after a change takes effect, you accept the new terms.</p>

        <h2>16. Contact</h2>
        <p>Questions about these terms? Email <?= $mail ?> or use our <a href="<?= e(url('/contact')) ?>">contact form</a>.</p>
    </div>
</section>
