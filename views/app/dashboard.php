<?php /** Dashboard, in the order of the Android app. @var array $tools  @var array $templates */ ?>
<section class="bp-home bp">
    <div class="a-container">
        <div class="bh-text">
            <p class="bh-hello"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><span id="greeting">Welcome</span></p>
            <h1>Design Your Dream Space</h1>
        </div>
        <svg class="bh-plan" viewBox="0 0 160 116" aria-hidden="true">
            <rect x="6" y="6" width="68" height="64" opacity=".26"/><rect x="74" y="6" width="80" height="38" opacity=".14"/>
            <rect x="6" y="70" width="104" height="40" opacity=".18"/><rect x="110" y="70" width="44" height="40" opacity=".3"/>
            <path pathLength="1" style="--d:0" d="M6 6H154"/><path pathLength="1" style="--d:1" d="M154 6V110"/><path pathLength="1" style="--d:2" d="M154 110H6"/><path pathLength="1" style="--d:3" d="M6 110V6"/>
            <path pathLength="1" style="--d:4" d="M74 6V52"/><path pathLength="1" style="--d:5" d="M6 70H56M74 70H110"/><path pathLength="1" style="--d:6" d="M110 70V92"/><path pathLength="1" style="--d:7" d="M74 44H126"/>
        </svg>
    </div>
</section>

<div class="a-container" style="padding-bottom:36px">
    <div class="home-grid">
        <div class="start-card pop" style="--i:0">
            <a class="start-btn" href="<?= e(url('/app/editor')) ?>"><?= icon('plus') ?> Start Drawing Plan</a>
            <a class="continue" id="continue" href="#" hidden>
                <span class="pc-pic"><canvas class="plan-pic" aria-hidden="true"></canvas></span>
                <div><strong>Continue drawing</strong><small></small></div>
                <?= icon('arrow') ?>
            </a>
        </div>
        <div class="ai-cards pop" style="--i:1">
            <a class="ai-card" style="background:linear-gradient(135deg,#6d28d9,#a83bd6)" href="<?= e(url('/app/ai')) ?>"><i class="bp-loop"></i><i class="bp-loop"></i><i class="bp-loop"></i><?= icon('sparkles') ?><strong>AI Floor Plans</strong><small>Describe a home, get a plan</small></a>
            <a class="ai-card" style="background:linear-gradient(135deg,#0f766e,#0a7a9c)" href="<?= e(url('/app/ai/analyzer')) ?>"><i class="bp-loop"></i><i class="bp-loop"></i><i class="bp-loop"></i><?= icon('image') ?><strong>AI Analyzer</strong><small>Turn a photo into a plan</small></a>
        </div>
    </div>

    <?php if ($templates): ?>
    <section class="home-sec pop" style="--i:2" aria-labelledby="h-tpl">
        <div class="home-title"><h2 id="h-tpl">Templates</h2><a href="<?= e(url('/app/templates')) ?>">See All</a></div>
        <div class="tpl-strip">
            <?php foreach ($templates as $t): ?>
                <a href="<?= e(url('/app/templates') . '#' . $t['cat']) ?>"><img src="<?= e(url('/assets/app/templates/' . $t['file'])) ?>" alt="" loading="lazy"><span><?= e($t['name']) ?></span></a>
            <?php endforeach; ?>
        </div>
    </section>
    <?php endif; ?>

    <section class="home-sec pop" style="--i:3" aria-labelledby="h-tools">
        <div class="home-title"><h2 id="h-tools">Tools</h2></div>
        <div class="tools-card">
            <?php foreach ($tools as [$name, $ic, $color, $href]): ?>
                <a href="<?= e(url($href)) ?>" style="--c:<?= e($color) ?>"><span><?= icon($ic) ?></span><?= e($name) ?></a>
            <?php endforeach; ?>
        </div>
    </section>

    <section class="home-sec" id="recent" hidden aria-labelledby="h-recent">
        <div class="home-title"><h2 id="h-recent">Recent Projects</h2><a href="<?= e(url('/app/plans')) ?>">See All</a></div>
        <div class="plan-strip" data-plans data-max="8" data-section="#recent"></div>
    </section>
    <noscript><p class="empty">Turn on JavaScript to see and edit your saved plans.</p></noscript>
</div>
