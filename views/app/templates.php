<?php /** @var array $templates */
$headLead = 'Jump-start your design with a ready-made floor plan template.';
$cats = array_unique(array_column($templates, 'cat'));
$headBottom = '<div class="tabs glass-tabs" data-filter-group role="toolbar" aria-label="Filter templates"><button type="button" class="is-active" data-filter="all">All</button>';
foreach ($cats as $c) {
    $headBottom .= '<button type="button" data-filter="' . e($c) . '">' . (int) $c . ' Bed</button>';
}
$headBottom .= '</div>';
require ROOT_DIR . '/views/app/_head.php';
?>
<div class="page-body">
    <div class="a-container">
        <div class="tpl-grid">
            <?php foreach ($templates as $i => $t): ?>
                <?php $p = $t['plan']; $meta = $p ? sprintf('%d bed • %d bath • %s × %s m', $p['bedrooms'], $p['bathrooms'], round($p['width'] / 100, 1), round($p['length'] / 100, 1)) : ''; ?>
                <a class="tpl-card pop" style="--i:<?= $i ?>" data-cat="<?= e($t['cat']) ?>" data-template data-meta="<?= e($meta) ?>" data-use="<?= $p ? e(url('/app/editor') . '?template=' . $t['cat'] . '-' . $t['num']) : '' ?>" data-name="<?= e($t['name']) ?>" href="<?= e(url('/assets/app/templates/' . $t['file'])) ?>">
                    <img src="<?= e(url('/assets/app/templates/' . $t['file'])) ?>" alt="" loading="lazy">
                    <b><?= (int) $t['cat'] ?> Bed</b>
                    <strong><?= e($t['name']) ?></strong>
                </a>
            <?php endforeach; ?>
        </div>
    </div>
</div>
<div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Template preview">
    <figure>
        <img src="" alt="">
        <figcaption>
            <div><strong></strong><small></small></div>
            <span class="lb-actions">
                <a class="btn btn-sm" data-use-template href="#"><?= icon('pencil') ?> Use this template</a>
                <a class="btn btn-sm btn-dark" data-download href="#" download><?= icon('download') ?> Download</a>
                <button class="btn btn-sm btn-dark" type="button" data-close>Close</button>
            </span>
        </figcaption>
    </figure>
</div>
