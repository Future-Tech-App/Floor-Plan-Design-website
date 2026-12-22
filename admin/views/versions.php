<?php /** @var array $values @var array $errors @var array $platforms */
$err = static fn (string $k) => isset($errors[$k]) ? '<em class="ad-err">' . e($errors[$k]) . '</em>' : '';
?>
<div class="ad-note ad-mb"><?= icon('device') ?><span>The Android and iPhone apps check these rules at <code>/api/v1/version.php</code> each time they start. Their version numbers differ, so each app has its own rules. App versions released before this check was added ignore them.</span></div>
<form method="post" action="<?= e(url('/admin/versions')) ?>">
    <?= csrf_field() ?>
    <section class="ad-card ad-mb">
        <div class="ad-card-head"><h2>General</h2></div>
        <div class="ad-card-body ad-form">
            <div class="ad-form-grid">
                <label class="ad-field"><span>Latest version</span><input name="latest_version" value="<?= e($values['latest_version']) ?>" placeholder="3.0.2"><small>Shown on the website only.</small><?= $err('latest_version') ?></label>
            </div>
            <label class="ad-check"><input type="checkbox" name="force_update_enabled" value="1" <?= $values['force_update_enabled'] === '1' ? 'checked' : '' ?>><span>Update rules on<small>Turn off to stop every update prompt in both apps without changing the numbers.</small></span></label>
        </div>
    </section>
    <?php foreach ($platforms as $p => $label): $min = 'force_update_min_version_' . $p; $opt = 'optional_update_version_' . $p; $blk = 'force_update_blocked_versions_' . $p; ?>
    <section class="ad-card ad-mb">
        <div class="ad-card-head"><h2><?= e($label) ?></h2><a class="ad-muted" href="<?= e(url('/api/v1/version.php?platform=' . $p . '&version=1.0')) ?>" target="_blank" rel="noopener">Test with version 1.0 →</a></div>
        <div class="ad-card-body ad-form">
            <div class="ad-form-grid">
                <label class="ad-field"><span>Optional update below</span><input name="<?= $opt ?>" value="<?= e($values[$opt]) ?>" placeholder="0.0.0"><small>Older apps see an “update available” prompt they can close.</small><?= $err($opt) ?></label>
                <label class="ad-field"><span>Force update below</span><input name="<?= $min ?>" value="<?= e($values[$min]) ?>" placeholder="0.0.0"><small>Older apps can’t be used until updated. Only use a version that is already in the store.</small><?= $err($min) ?></label>
                <label class="ad-field"><span>Blocked versions</span><input name="<?= $blk ?>" value="<?= e($values[$blk]) ?>" placeholder="3.0.0, 3.0.1"><small>Comma-separated versions that must always update.</small><?= $err($blk) ?></label>
            </div>
        </div>
    </section>
    <?php endforeach; ?>
    <button class="ad-btn ad-btn-primary" type="submit">Save rules</button>
</form>
