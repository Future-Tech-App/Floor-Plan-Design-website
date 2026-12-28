<?php
/**
 * Blueprint page header (Android: BlueprintPage.kt).
 * @var string $pageTitle  @var string|null $headLead    line under the title
 * @var array|null $headBack     [url, label]; the dashboard by default
 * @var string|null $headActions trusted HTML on the right  @var string|null $headBottom trusted HTML under the title (tabs, picture)
 */
[$backUrl, $backLabel] = $headBack ?? [url('/app'), 'Back to the dashboard'];
?>
<section class="page-head bp">
    <div class="a-container">
        <div class="ph-row">
            <a class="ph-back" href="<?= e($backUrl) ?>" aria-label="<?= e($backLabel) ?>" title="<?= e($backLabel) ?>"><?= icon('chevron-left') ?></a>
            <div class="ph-text">
                <h1><?= e($pageTitle) ?></h1>
                <?php if (!empty($headLead)): ?><p data-head-lead><?= e($headLead) ?></p><?php endif; ?>
            </div>
            <?php if (!empty($headActions)): ?><div class="ph-actions"><?= $headActions ?></div><?php endif; ?>
        </div>
        <?php if (!empty($headBottom)): ?><div class="ph-bottom"><?= $headBottom ?></div><?php endif; ?>
    </div>
</section>
