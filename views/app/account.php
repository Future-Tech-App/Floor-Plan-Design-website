<?php
/** Who is signed in, what they have saved and their account (Android: ProfileScreen.kt). @var array|null $user */
$svg = static fn (string $p): string => '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' . $p . '</svg>';
$cloud = '<path d="M17.5 19a4.5 4.5 0 0 0 .6-8.96A6.5 6.5 0 0 0 5.6 11.6 3.8 3.8 0 0 0 6.3 19Z"/>';
$next = $svg('<path d="m9 6 6 6-6 6"/>');
$name = $user ? (trim((string) $user['name']) ?: (string) strstr((string) $user['email'], '@', true)) : 'Guest';
$words = preg_split('/\s+/u', trim($name)) ?: [];
$initials = mb_strtoupper(implode('', array_map(static fn (string $w): string => mb_substr($w, 0, 1), array_slice($words, 0, 2)))) ?: '?';
$person = '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>';
$headLead = $user ? 'Your Floor Plan Designer account' : 'You are not signed in';
$headBottom = '<div class="ac-person"><div class="ac-photo"><i class="ac-ring bp-loop" aria-hidden="true"></i><span aria-hidden="true">' . ($user ? e($initials) : $svg($person)) . '</span>'
    . ($user && $user['picture'] !== '' ? '<img src="' . e($user['picture']) . '" alt="" referrerpolicy="no-referrer" onerror="this.remove()">' : '') . '</div>'
    . '<strong>' . e($name) . '</strong>' . ($user ? '<span class="ac-mail">' . e($user['email']) . '</span>' : '')
    . '<span class="ac-how">' . ($user ? $svg('<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6Z"/><path d="m9 12 2 2 4-4"/>') . e(['google' => 'Google', 'apple' => 'Apple'][$user['method']] ?? 'Email') : $svg($person) . 'Guest') . '</span></div>';
require ROOT_DIR . '/views/app/_head.php';
$row = static function (string $color, string $paths, string $title, ?string $text, string $attrs, string $tag) use ($svg, $next): string {
    return "<$tag class=\"ac-row\" style=\"--c:$color\" $attrs><i>" . $svg($paths) . '</i><span><b>' . e($title) . '</b>' . ($text !== null ? '<small>' . e($text) . '</small>' : '') . "</span>$next</$tag>";
};
?>
<div class="page-body">
    <div class="a-container ac">
        <section class="ac-card ac-made pop" aria-label="What you have saved">
            <a href="<?= e(url('/app/plans')) ?>"><b data-count-plans>–</b><span>Saved Plans</span></a>
            <a href="<?= e(url('/app/notes')) ?>"><b data-count-notes>–</b><span>Notes</span></a>
            <a href="<?= e(url('/app/plans')) ?>" data-cloud="<?= $user ? 'wait' : 'off' ?>">
                <b><span class="ac-on"><?= $svg($cloud . '<path d="m9 14.5 2 2 4-4"/>') ?></span><span class="ac-off"><?= $svg($cloud . '<path d="m3 3 18 18"/>') ?></span></b>
                <span>Cloud backup</span><span class="visually-hidden" data-cloud-text></span>
            </a>
        </section>
        <?php if (!$user): ?>
        <section class="ac-card ac-signin pop" style="--i:1">
            <p>Sign in to save your plans and notes to your account and open them on any computer.</p>
            <button type="button" data-auth-open><?= $svg('<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>') ?>Sign in</button>
        </section>
        <?php endif; ?>
        <section class="ac-card pop" style="--i:2">
            <?= $row('#b45309', '<path d="M3 18h18M4 15 3 6l5 4 4-6 4 6 5-4-1 9Z"/>', 'Premium', 'Plans for the Android and iPhone apps', 'href="' . e(url('/premium')) . '"', 'a') ?>
            <?= $row('#1e88e5', '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>', 'Help & support', 'Questions and how to reach us', 'href="' . e(url('/support')) . '"', 'a') ?>
        </section>
        <?php if ($user): ?>
        <section class="ac-card pop" style="--i:3">
            <?= $row('#546e7a', '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', 'Log out', null, 'type="button" data-auth-signout', 'button') ?>
            <?= $row('#c62828', '<circle cx="10" cy="8" r="4"/><path d="M2 21a8 8 0 0 1 14-5M17 19h5"/>', 'Delete account', 'Removes your account, plans and notes for good', 'type="button" data-auth-delete data-danger', 'button') ?>
        </section>
        <?php endif; ?>
    </div>
</div>
<script>
document.addEventListener('DOMContentLoaded', function () {
    var show = function () {
        var notes = []; try { notes = JSON.parse(localStorage.getItem('floor_plan_notes') || '[]'); } catch (e) { /* ignore */ }
        var st = FPSync.status(), cloud = document.querySelector('[data-cloud]'), on = !!FPAuth.user();
        document.querySelector('[data-count-plans]').textContent = st.total;
        document.querySelector('[data-count-notes]').textContent = Array.isArray(notes) ? notes.length : 0;
        cloud.setAttribute('data-cloud', !on ? 'off' : st.synced === st.total ? 'on' : 'wait');
        cloud.querySelector('[data-cloud-text]').textContent = !on ? ': off' : st.synced === st.total ? ': everything is saved' : ': some plans are not saved yet';
    };
    show();
    document.addEventListener('fpd:synced', show);
    document.addEventListener('fpd:plans-changed', show);
    document.addEventListener('fpd:auth', function () { setTimeout(function () { location.reload(); }, 50); });
});
</script>
