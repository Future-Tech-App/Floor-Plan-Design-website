<?php
$headLead = 'Saved to your account';
$headActions = '<div class="ph-select"><select id="plan-sort" aria-label="Sort plans"><option value="recent">Recent</option><option value="name">Name</option><option value="oldest">Oldest</option></select></div>'
    . '<label class="ph-btn ph-btn-glass">' . icon('upload') . ' Import<input type="file" id="plan-import" accept="application/json,.json" class="visually-hidden" aria-label="Import a plan file (.json)"></label>'
    . '<a class="ph-btn" href="' . e(url('/app/editor')) . '">' . icon('plus') . ' New project</a>';
require ROOT_DIR . '/views/app/_head.php';
?>
<div class="page-body">
    <div class="a-container">
        <div class="sync-status" id="sync-status" role="status" hidden>
            <?= icon('upload') ?><span data-sync-label>Checking backups…</span>
            <button type="button" class="btn btn-outline btn-sm" data-sync-now>Sync now</button>
        </div>
        <div class="plan-list" data-plans data-actions data-count="[data-head-lead]" data-empty="#plans-empty"></div>
        <div class="bp-empty" id="plans-empty" hidden>
            <span><?= icon('home') ?></span><strong>No saved plans</strong><p>Start creating your first project</p>
            <a class="btn" href="<?= e(url('/app/editor')) ?>"><?= icon('plus') ?> Create New Project</a>
        </div>
        <section class="phone-plans" id="phone-plans" aria-labelledby="h-phone" hidden>
            <h2 id="h-phone">From your phone</h2>
            <p data-phone-note role="status"></p>
            <div class="plan-list"></div>
        </section>
        <noscript><p class="empty">Turn on JavaScript to see and edit your saved plans.</p></noscript>
    </div>
</div>
<script src="<?= e(asset('/assets/app/templates.js')) ?>" data-plans="<?= e(asset('/assets/app/templates/plans.json')) ?>" defer></script>
<script src="<?= e(asset('/assets/app/phone-plans.js')) ?>" defer></script>
