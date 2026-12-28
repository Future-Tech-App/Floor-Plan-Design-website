<?php /** @var array $site */ ?>
<?php
$bannerTitle  = 'Privacy Policy';
$bannerImage  = 'interior/banner-plan.jpg';
$bannerKicker = 'Legal';
$bannerLead   = 'Last updated: December 28, 2026';
require ROOT_DIR . '/views/partials/page_banner.php';
$mail = '<a href="mailto:' . e($site['support_email']) . '">' . e($site['support_email']) . '</a>';
?>

<section class="section">
    <div class="container narrow prose">
        <p>This policy explains what information we handle when you use <?= e($site['name']) ?>: the Android and iOS apps (“the apps”), the web app at <a href="<?= e(url('/app')) ?>">/app</a> and this website. It also explains why we handle it, how long we keep it and the choices you have.</p>

        <h2>1. The short version</h2>
        <ul>
            <li>In the apps an account is <strong>optional</strong>. In the web app you can draw without one, and sign in with Apple, Google or your email when you want to save.</li>
            <li>Your floor plans and notes are <strong>saved on our server</strong> so you don't lose them, unless your app keeps them only on your device (see section 2). Our team can view the copies on our server.</li>
            <li>The free apps show ads. The web app and this website have <strong>no ads</strong>.</li>
            <li>AI features send what you type or upload to an AI provider, and only when you use them.</li>
            <li>We don't sell your plans, notes or account details, and we never ask for your phone number, postal address or precise location.</li>
            <li>You can ask us to <a href="#delete-account">delete your account and data</a> at any time.</li>
        </ul>

        <h2>2. Floor plans and notes</h2>
        <p>When you save a floor plan in the web app, or in the apps in the cases below, a copy of it (its name, walls, rooms, doors, windows, furniture, labels and other drawing details) is sent to our server. When you save or delete a note, your current list of notes (title, text and category) is sent as well. We use these copies to keep your work safe, to give it back to you and to understand how our products are used.</p>
        <ul>
            <li><strong>As a guest in newer versions of the apps,</strong> your plans and notes stay on your device. “Sync my plans” is off while you are signed out, and the app doesn’t send them to us. They are sent when you sign in and sync is on. If an older version already sent a copy, deleting a plan in the app also deletes our copy of that plan, and changing or deleting any note deletes our copy of all your notes.</li>
            <li><strong>Signed in to a newer version of the apps with sync off,</strong> new and changed plans and notes stay on your device. Deleting a plan still deletes our copy. Our last copy of your notes, including notes you deleted since, stays in your account until you turn sync on again or delete your account.</li>
            <li><strong>As a guest in older versions of the apps,</strong> a copy of your plans and notes is sent to our server and linked to a random ID that your device creates. We store only a scrambled (hashed) version of that ID, and nothing with the copy that identifies you, unless you wrote it in a plan or note yourself. Updating the app doesn’t by itself delete copies that were sent earlier.</li>
            <li><strong>Signed in to the apps,</strong> your plans are kept in your account. Other devices signed in to the same account with the same kind of app (Android or iOS) can download, change and delete them. If you sign in to the web app with the same account, it shows these plans too; what you change there is saved as a separate copy. Plans and notes you saved on that device as a guest are added to your account when you sign in.</li>
            <li><strong>In the web app,</strong> plans and notes are kept in your account and appear in every browser where you sign in.</li>
        </ul>
        <p>When you delete a plan while signed in, we delete our copy. For the apps we also remember the ID of the deleted plan, but not its contents, so that it is removed from your other devices.</p>

        <h2>3. Your account</h2>
        <h3>In the apps</h3>
        <p>Sign-in is provided by Google's Firebase Authentication. You can use an email address and password, or another option the app offers, such as Google. Firebase handles your password; we never see it. When you are signed in, our server stores your name, email address, account ID, profile photo link (if you use Google), the dates you joined and last signed in, and which account your device is signed in to.</p>
        <h3>In the web app</h3>
        <p>To save, you create an account with your email address and a password, or sign in with Apple or Google. When you open the sign-in box, your browser loads sign-in scripts from Google; these also open Apple's sign-in window if you choose Apple.</p>
        <ul>
            <li><strong>Google</strong> tells us your name, email address, profile photo link and Google account ID.</li>
            <li><strong>Email and Apple</strong> use Google's Firebase Authentication, as in the apps. Your password goes from your browser straight to Firebase; we never see it. With Apple you can choose to hide your real email address.</li>
        </ul>
        <p>We store these details with the dates you joined and last signed in. If you use the same account in the apps and the web app, both are treated as one account.</p>
        <h3>How we use account details</h3>
        <p>We use them to run your account, to keep your plans and notes together and, if needed, to contact you about your account or a question you sent us. We don't use them for advertising. Our team can see your name and email next to your saved plans and notes.</p>
        <p>When you sign out of an app, new backups from that device are no longer linked to your account. What is already in your account stays there. Signing out of the web app removes your plans and notes from that browser; they stay in your account.</p>

        <h2>4. Other information from the apps</h2>
        <h3>App profile (Google Firebase)</h3>
        <p>The apps may store a small profile in Google Firebase, <strong>also for guests</strong>. It can contain an account or anonymous guest ID, your name and email if you are signed in, your device model, operating system and app version, language, number of saved plans, when you first and last used the app, and a notification ID. We use it to support the apps and to send notifications.</p>
        <h3>Notifications</h3>
        <p>Notifications are delivered through Google's Firebase Cloud Messaging and, on iOS, by Apple. You can turn them off in your device settings.</p>
        <h3>Usage and crash reports</h3>
        <p>Firebase Analytics records how the apps are used (for example, that a plan was created or exported) with an app ID, device information and approximate location. Firebase Crashlytics collects crash reports so that we can fix problems.</p>
        <h3>Ads</h3>
        <p>If you don't have Premium, Google AdMob shows ads in the apps. It may collect your device's advertising ID, device information, approximate location based on your IP address, and how you interact with ads. Where the law requires it, you are asked for consent, and on iOS you are asked before you are tracked. You can reset or limit the advertising ID in your device settings. There are no ads while Premium is active. See <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">how Google uses this information</a>.</p>
        <h3>Purchases</h3>
        <p>Google Play or the Apple App Store handles payments. We learn which plan was bought and whether it is active, but never your card or bank details.</p>
        <h3>Camera, photos and files</h3>
        <p>The apps use your camera, photos or files only when you choose a feature that needs them, such as analysing a picture of a plan. You can withdraw these permissions in your device settings.</p>

        <h2>5. AI features</h2>
        <p>These features run only when you start them:</p>
        <ul>
            <li><strong>Floor plan generator:</strong> the description you type is sent to an AI provider.</li>
            <li><strong>Floor plan analyzer:</strong> the picture you choose is sent to an AI provider. Where the analyzer runs on your phone instead, the picture stays there.</li>
            <li><strong>Assistant in the apps:</strong> your question and a short list of the rooms in your plan are sent to an AI provider.</li>
        </ul>
        <p>Our AI provider is Groq. In the web app, requests go through our server, which passes them on and does not store your text or picture. If an app lets you enter your own API key, the key is kept in your device's secure storage and requests go to the provider you chose, under its terms. Please don't submit personal or confidential information.</p>

        <h2>6. This website and the web app</h2>
        <ul>
            <li><strong>Contact form:</strong> we store your name, email address, subject, message, IP address and browser type so that we can reply and prevent spam.</li>
            <li><strong>Cookies:</strong> we use a session cookie for security and, if you sign in to the web app, a cookie named <code>fpd_user</code> that keeps you signed in for up to 60 days. We store only a scrambled copy of its code, and signing out deletes it. We set no advertising or analytics cookies. Google may set its own cookies when you open the Google sign-in box.</li>
            <li><strong>Browser storage:</strong> the web app keeps your plans, notes, unsaved drawings and settings in your browser so that it works quickly.</li>
            <li><strong>Page views:</strong> we count daily views per page, without cookies, IP addresses or visitor IDs.</li>
            <li><strong>Abuse protection:</strong> we record your IP address when you or your app save or load plans and notes, sign in to an app or use AI features, to limit excessive use.</li>
            <li><strong>Fonts:</strong> pages load fonts from Google Fonts, so Google receives your IP address.</li>
        </ul>

        <h2>7. Who receives information</h2>
        <p>We share information only with the companies that help us run our products, and only as described above:</p>
        <ul>
            <li>Google: sign-in, app profile, notifications, usage and crash reports, ads, fonts and Google Play</li>
            <li>Apple: the App Store and iOS notifications</li>
            <li>Groq: AI features</li>
            <li>our web hosting provider, which stores our server's data</li>
        </ul>
        <p>We may also disclose information if the law requires it, or to protect our users, our rights or the security of our services. These companies may process information in countries other than yours, including the United States.</p>

        <h2>8. How long we keep it</h2>
        <ul>
            <li><strong>Plans and notes:</strong> until you delete them, or ask us to delete them or your account.</li>
            <li><strong>Accounts and IDs of deleted plans:</strong> until you ask us to delete the account.</li>
            <li><strong>Contact messages:</strong> as long as we need them to deal with your request.</li>
            <li><strong>IP addresses for abuse protection:</strong> normally one to two days.</li>
            <li><strong>Usage and crash reports:</strong> according to Google's Firebase retention settings.</li>
        </ul>
        <p>Deleted information can remain in backup copies of our database for a limited time.</p>

        <h2 id="delete-account" style="scroll-margin-top:90px">9. Deleting your account and data</h2>
        <ul>
            <li><strong>One plan or note:</strong> delete it in the app or the web app. If you are signed out, a plan that is already in your account stays there, so sign in first.</li>
            <li><strong>Your whole account, by yourself:</strong> in an app that offers it, choose <strong>Delete account</strong> in your profile or the settings. In the web app, open the menu with your name at the top and choose <strong>Delete account</strong>. This deletes your account and all plans and notes saved in it from our server, for all your devices and the web, straight away.</li>
            <li><strong>Your whole account, by email:</strong> write to <?= $mail ?> from the address you sign in with. You don't need the app for this.</li>
            <li><strong>Guests:</strong> delete your plans and notes in the app <strong>before</strong> you uninstall it. Uninstalling removes them from your device, but not copies that were sent to us, and afterwards we usually can't tell which copies were yours.</li>
        </ul>
        <p>Deleting your account doesn't cancel a subscription; cancel it in Google Play or the App Store. Plans saved on a phone itself stay there until you delete them or uninstall the app. After a deletion we keep a scrambled copy of your app account ID for up to a year, only so that a phone that is still signed in can't bring the account back.</p>
        <p>We may ask you to confirm that an account is yours. We aim to complete requests by email within 30 days.</p>

        <h2>10. Your rights</h2>
        <p>Depending on where you live, you may have the right to see, correct, delete or receive a copy of your personal information, to object to or limit how we use it, and to withdraw consent. Email <?= $mail ?> to use these rights. You can also complain to your local data protection authority.</p>
        <p>If you are in the European Economic Area or the United Kingdom, we rely on these legal grounds: providing the service you asked for (your account, saving and syncing, AI features you start, purchases), our legitimate interests (security, preventing abuse, fixing problems and improving our products) and your consent where it is required, such as for personalised ads.</p>

        <h2>11. Security</h2>
        <p>Information travels between your device and our server over an encrypted connection (HTTPS). Access to our admin area is limited to our team. No system is completely secure, so please use a strong, unique password.</p>

        <h2>12. Children</h2>
        <p>Our products are not meant for children under 13, or under the higher minimum age that applies where you live, and we don't knowingly collect their personal information. If you believe a child has given us information, contact us and we will delete it.</p>

        <h2>13. Changes to this policy</h2>
        <p>We may update this policy when our products or the law change. The date at the top shows the latest version. If a change is important, we will tell you on this website or in the apps.</p>

        <h2>14. Contact</h2>
        <p>Questions about privacy? Email <?= $mail ?> or use our <a href="<?= e(url('/contact')) ?>">contact form</a>.</p>
    </div>
</section>
