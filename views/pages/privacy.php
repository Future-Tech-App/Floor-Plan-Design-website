<?php /** @var array $site */ ?>
<?php
$bannerTitle  = 'Privacy Policy';
$bannerImage  = 'interior/banner-plan.jpg';
$bannerKicker = 'Legal';
$bannerLead   = 'Last updated: December 23, 2026';
require ROOT_DIR . '/views/partials/page_banner.php';
?>

<section class="section">
    <div class="container narrow prose">
        <p>This policy explains what information <?= e($site['name']) ?> (“the app”) and this website handle, why, and the choices you have.</p>

        <h2>1. Summary</h2>
        <ul>
            <li>In the Android and iOS apps an account is <strong>optional</strong>: you can continue as a guest, or sign in, in which case we receive your name and email address (and your profile photo if you use Google). The web app asks you to <strong>sign in with Google</strong> before you save, and we then receive your name, email address and profile photo from Google. We never ask for your phone number, address or precise location.</li>
            <li>Your floor plans and notes are <strong>saved to our server</strong>: if you use a mobile app as a guest they are linked only to a random ID, and if you are signed in to a mobile app or the web app they are linked to your account. Settings stay on your device.</li>
            <li>Some features use third-party services (ads, analytics, crash reporting, optional AI tools) that receive limited data as described below.</li>
            <li>All network traffic is encrypted with HTTPS/TLS.</li>
        </ul>

        <h2>2. Data stored on your device</h2>
        <p>Projects, floors, layers, furniture placements, notes, preferences and any API keys you enter are saved locally (API keys in encrypted secure storage). Apart from the backups described below, we cannot see this data. Uninstalling the app or clearing its data deletes it.</p>

        <h3>Plan and note backups</h3>
        <p>When you save a floor plan in the app or the web app, a copy of the plan (its name, walls, rooms, doors, windows and furniture) is sent to our server over HTTPS. The copy is linked to a random ID that your device creates; we store only a scrambled (hashed) version of that ID. If you use a mobile app as a guest, we store nothing with the copy that identifies you, such as your name, email or advertising ID. If you sign in to a mobile app, the backups from that device, <strong>including plans and notes you saved before signing in</strong>, are also linked to your account (see “Your account in the mobile apps” below). Plans saved in the web app are linked to your account (see section 4), so they appear in every browser where you sign in. We keep backups so your plans are safe and to understand how the app is used, and our team can view them. When you delete a plan, its backup is deleted too.</p>
        <p>Notes you write in the app or the web app are backed up the same way: each time you save or delete a note, your device sends its current list of notes (title, text and category), which replaces the copy on our server.</p>

        <h3>Your account in the mobile apps</h3>
        <p>Sign-in in the Android and iOS apps is provided by Google's Firebase Authentication. You can use an email address and password, or another sign-in option the app offers, such as Google. Firebase handles your password; we never see it. If you continue as a guest, Firebase gives the app an anonymous ID that contains no name or email.</p>
        <p>When you are signed in, the app sends our server proof of your sign-in. We store your name, email address, account ID, profile photo link (if you use Google) and the dates you joined and last signed in, and which account your device is signed in to. Our team can see your name and email next to your backed-up plans and notes. We use them only to run your account and, if needed, to reply to you — never for advertising. If you use the same Google account in the web app, both are treated as one account.</p>
        <p>While you are signed in, your floor plans are kept in your account on our server. Your other devices signed in to the same account with the same kind of app can download, change and delete them, and we remember the IDs of plans you delete so that they are removed from those devices too.</p>
        <p>When you sign out, we stop linking new backups from that device to your account. Backups already linked to your account stay linked until you delete them or ask us to delete your account.</p>

        <h2>3. Data handled by third parties</h2>
        <h3>Advertising (Google AdMob)</h3>
        <p>For users without Pro, Google AdMob shows ads. It may collect your device's advertising ID, device information, approximate (IP-based) location and ad interactions. In the EEA and UK you are asked for consent; on iOS you are asked for tracking permission. You can reset or limit your advertising ID in your device settings. Buying Pro removes ads.</p>

        <h3>Analytics and crash reports (Firebase)</h3>
        <p>Firebase Analytics records app usage events (for example, a plan was created, saved or exported) along with an app instance ID, device information and approximate location. Firebase Crashlytics collects crash logs and diagnostics so we can fix bugs. Firebase Remote Config downloads app settings and does not collect personal data.</p>

        <h3>Optional AI features</h3>
        <p>If you use the AI floor plan generator, the text description you type is sent to an AI provider to produce a layout. If you use the floor plan analyzer, the photo you choose or take is sent to the provider to detect rooms. Only use these features with content you are comfortable sharing. They are never used unless you start them.</p>

        <h3>Purchases, reviews and updates</h3>
        <p>Purchases are processed by Google Play or the Apple App Store. We receive confirmation of the purchase but never your payment details. In-app review and update prompts are provided by the store.</p>

        <h2>4. This website and the web app</h2>
        <p>When you send a message through our contact form we store your name, email, subject, message, IP address and browser user-agent so we can reply and prevent spam. We use a session cookie for security (CSRF protection) only — no advertising cookies are set by this site. The site loads its fonts from Google Fonts, so your browser sends your IP address to Google when you visit.</p>
        <p>The web app at <a href="<?= e(url('/app/')) ?>">/app</a> stores your plans and settings in your browser's local storage. The web app shows no ads and has no in-app purchases.</p>
        <p><strong>Your account (web app).</strong> To save plans and notes in the web app you sign in with Google. When you open the sign-in box, your browser loads Google's sign-in script from accounts.google.com, and Google tells us your name, email address, profile photo link and Google account ID. We store these with the dates you joined and last signed in, and link the plans and notes you save in the web app to your account. Our team can see your name and email next to your saved plans and notes. We use them only to run your account and, if needed, to reply to you — never for advertising. To keep you signed in we set a cookie (<code>fpd_user</code>) for up to 60 days; it holds a random code, and we store only a scrambled (hashed) copy of it. Signing out deletes the cookie and removes your plans and notes from that browser; they stay in your account.</p>
        <p>We count page views on this website and the web app to see which pages are used. Only a daily total per page is stored — no cookies, IP address or visitor ID.</p>
        <p>When you use the AI generator or analyzer in the web app, your text or photo is sent to our server, which forwards it to the AI provider. Our server does not store the text or photo; it records your IP address and the time of the request for up to 30 days to prevent abuse (rate limiting).</p>

        <h2>5. How long we keep data</h2>
        <p>Contact messages are kept as long as needed to resolve your request and then deleted. Plan and note backups are kept until you delete them on your device or ask us to delete them. Accounts from the mobile apps and the web app, and the plans and notes linked to them, are kept until you ask us to delete the account. Analytics and crash data are retained according to Google's Firebase retention settings.</p>

        <h2>6. Your rights and data deletion</h2>
        <p>You can delete all on-device data by uninstalling the app, and delete a plan's backup by deleting the plan. To delete your mobile app or web app account together with all plans and notes linked to it, email us from the address you sign in with. To request deletion of all your plan and note backups, access to or deletion of contact messages, or deletion of analytics and crash data associated with your device, email <a href="mailto:<?= e($site['support_email']) ?>"><?= e($site['support_email']) ?></a>.</p>

        <h2>7. Children</h2>
        <p>The app is not directed to children under 13 and we do not knowingly collect personal information from them.</p>

        <h2>8. Changes</h2>
        <p>We may update this policy. The date at the top shows the latest revision.</p>

        <h2>9. Contact</h2>
        <p>Questions? Email <a href="mailto:<?= e($site['support_email']) ?>"><?= e($site['support_email']) ?></a> or use our <a href="<?= e(url('/contact')) ?>">contact form</a>.</p>
    </div>
</section>
