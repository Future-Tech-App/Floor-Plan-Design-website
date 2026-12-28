/* Blueprint look: motion rules, sliding tabs, dialogs and plan pictures shared by the web app's
 * pages, the editor and the 3D view. Follows the Android app's MotionClock, GlassTabs,
 * BlueprintDialog and PlanThumbnail. Loaded before app.js. */
(function () {
    'use strict';
    var html = document.documentElement;
    var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

    // ---------------------------------------------------------------- icons used by scripts
    var ICONS = {
        x: '<path d="M18 6 6 18M6 6l12 12"/>', trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
        pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>', save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
        text: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>', layers: '<path d="M3 5h18v14H3zM3 12h18M9 5v7M15 12v7"/>', clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
        share: '<path d="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>', download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
        cube: '<path d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7Z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/>',
        school: '<path d="M12 4 1.5 9.5 12 15l10.5-5.5Z"/><path d="M5.5 12v5c2 2 4.200 2.500 6.500 2.500s4.500-.5 6.500-2.500v-5M22.500 9.500V15"/>',
        more: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>'
    };
    function icon(n) { return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>'; }

    // ---------------------------------------------------------------- motion
    // Decorations rest while the visitor touches or scrolls, until 250 ms after, and while hidden.
    var restTimer = null, touching = false;
    function rest() {
        html.classList.add('bp-rest'); clearTimeout(restTimer);
        restTimer = setTimeout(function () { if (!touching && !document.hidden) html.classList.remove('bp-rest'); }, 250);
    }
    document.addEventListener('scroll', rest, { passive: true, capture: true });
    document.addEventListener('touchstart', function () { touching = true; rest(); }, { passive: true });
    ['touchend', 'touchcancel'].forEach(function (t) { document.addEventListener(t, function () { touching = false; rest(); }, { passive: true }); });
    document.addEventListener('visibilitychange', rest);
    if (window.IntersectionObserver) {
        var seen = new IntersectionObserver(function (list) { list.forEach(function (e) { e.target.classList.toggle('bp-away', !e.isIntersecting); }); });
        document.querySelectorAll('.bp, .ai-cards').forEach(function (el) { seen.observe(el); });
    }

    setTimeout(function () { html.classList.add('bp-in'); }, 1400);

    // ---------------------------------------------------------------- sliding tabs
    function glass(el) {
        var tabs = [].slice.call(el.querySelectorAll('button'));
        var place = function () { el.style.setProperty('--n', tabs.length); el.style.setProperty('--at', Math.max(0, tabs.findIndex(function (b) { return b.classList.contains('is-active'); }))); };
        new MutationObserver(place).observe(el, { attributes: true, attributeFilter: ['class'], subtree: true });
        place();
    }
    document.querySelectorAll('.glass-tabs').forEach(glass);

    // Template cards lean towards the pointer.
    if (window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) {
        document.querySelectorAll('.tpl-card').forEach(function (c) {
            c.addEventListener('pointermove', function (e) {
                var r = c.getBoundingClientRect();
                c.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 14 + 'deg');
                c.style.setProperty('--rx', -((e.clientY - r.top) / r.height - .5) * 12 + 'deg');
            });
            c.addEventListener('pointerleave', function () { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); });
        });
    }

    // ---------------------------------------------------------------- plan pictures
    var TINTS = ['#64b5f6', '#ffb74d', '#81c784', '#ba68c8', '#4dd0e1', '#f06292'];
    // Room colours the editor hands out by itself; these are too pale to tell apart when small.
    var DEFAULTS = ['#e3f2fd', '#e8f5e9', '#fff3e0', '#fce4ec', '#ede7f6', '#e0f7fa', '#f1f8e9', '#eceff1'];
    function itemCorners(i) {
        var a = (i.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), w = i.w / 2, h = i.h / 2;
        return [[-w, -h], [w, -h], [w, h], [-w, h]].map(function (p) { return { x: i.x + p[0] * c - p[1] * s, y: i.y + p[0] * s + p[1] * c }; });
    }
    function thumb(canvas, plan, inset) {
        var w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
        var dpr = Math.min(window.devicePixelRatio || 1, 2), c = canvas.getContext('2d');
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.fillStyle = '#f1f6fe'; c.fillRect(0, 0, w, h);
        c.strokeStyle = 'rgba(30,111,240,.08)'; c.lineWidth = 1; c.beginPath();
        for (var gx = 14; gx < w; gx += 14) { c.moveTo(gx + .5, 0); c.lineTo(gx + .5, h); }
        for (var gy = 14; gy < h; gy += 14) { c.moveTo(0, gy + .5); c.lineTo(w, gy + .5); }
        c.stroke();
        if (!plan) return;
        plan = window.FPStore ? FPStore.normalize(plan) : plan;
        var items = plan.items.map(itemCorners), pts = [].concat.apply([], items);
        plan.rooms.forEach(function (r) { pts = pts.concat(r.pts); });
        plan.walls.forEach(function (l) { pts.push({ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }); });
        if (!pts.length) return;
        var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        pts.forEach(function (p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
        var m = inset || 9, s = Math.min((w - 2 * m) / Math.max(1, x1 - x0), (h - 2 * m) / Math.max(1, y1 - y0));
        var X = function (x) { return w / 2 + (x - (x0 + x1) / 2) * s; }, Y = function (y) { return h / 2 + (y - (y0 + y1) / 2) * s; };
        var path = function (p) { c.beginPath(); p.forEach(function (q, i) { c[i ? 'lineTo' : 'moveTo'](X(q.x), Y(q.y)); }); c.closePath(); };
        plan.rooms.forEach(function (r, i) {
            var own = /^#[0-9a-f]{6}$/i.test(r.color || '') && DEFAULTS.indexOf(r.color.toLowerCase()) < 0;
            var pic = (window.FPFloors || {})[r.pic]; if (pic) { path(r.pts); c.fillStyle = pic; c.fill(); return; }
            path(r.pts); c.globalAlpha = own ? 1 : .24; c.fillStyle = own ? r.color : TINTS[i % TINTS.length]; c.fill(); c.globalAlpha = 1;
        });
        c.strokeStyle = 'rgba(31,58,95,.55)'; c.lineWidth = 1;
        items.forEach(function (p) { path(p); c.stroke(); });
        var wide = function (l) { return Math.max(1.6, Math.min(4, (l.t || 15) * s)); }, byId = {};
        c.strokeStyle = '#1f3a5f'; c.lineCap = 'square';
        plan.walls.forEach(function (l) { byId[l.id] = l; c.lineWidth = wide(l); c.beginPath(); c.moveTo(X(l.x1), Y(l.y1)); c.lineTo(X(l.x2), Y(l.y2)); c.stroke(); });
        c.lineCap = 'butt';
        plan.openings.forEach(function (o) {
            var l = byId[o.wall], len = l && Math.hypot(l.x2 - l.x1, l.y2 - l.y1); if (!len) return;
            var ux = (l.x2 - l.x1) / len, uy = (l.y2 - l.y1) / len, cx = l.x1 + (l.x2 - l.x1) * o.t, cy = l.y1 + (l.y2 - l.y1) * o.t;
            c.beginPath(); c.moveTo(X(cx - ux * o.w / 2), Y(cy - uy * o.w / 2)); c.lineTo(X(cx + ux * o.w / 2), Y(cy + uy * o.w / 2));
            c.strokeStyle = '#f1f6fe'; c.lineWidth = wide(l) + 1; c.stroke();
            if (o.kind === 'window') { c.strokeStyle = '#2f9bff'; c.lineWidth = 1.5; c.stroke(); }
        });
    }

    // ---------------------------------------------------------------- dialogs
    // show({ title, icon, sub, message, body, wide, sheet, stake, planName, buttons, keep, setup })
    //   → a promise for the pressed button's id, or null when it was closed.
    function show(o) {
        return new Promise(function (resolve) {
            var d = document.createElement('dialog'), id = 'bd' + Math.random().toString(36).slice(2, 8), answer = null;
            d.className = 'bp-dialog' + (o.wide ? ' is-wide' : '') + (o.sheet ? ' is-sheet' : '');
            d.setAttribute('aria-labelledby', id);
            var buttons = (o.buttons || []).map(function (b) { return '<button type="' + (b.submit ? 'submit' : 'button') + '" class="' + (b.kind || 'quiet') + '" data-answer="' + b.id + '">' + esc(b.text) + '</button>'; }).join('');
            d.innerHTML = '<form method="dialog" style="display:contents">' + (o.stake
                ? '<div class="bd-stake"><div class="bp"></div><div class="bd-sheet bp-loop"><canvas class="plan-pic"></canvas><b>' + icon('pencil') + '</b></div></div>' +
                  '<div class="bd-center"><div class="bd-name">' + esc(o.planName || '') + '</div><h2 id="' + id + '">' + esc(o.title) + '</h2><p>' + esc(o.message || '') + '</p></div>'
                : '<div class="bd-head bp"><div class="bd-bar"><span>' + icon(o.icon) + '</span><h2 id="' + id + '">' + esc(o.title) + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</h2>' +
                  '<button type="button" class="bd-x" data-answer="" aria-label="Close">' + icon('x') + '</button></div>' + (o.head || '') + '</div>' +
                  '<div class="bd-body">' + (o.message ? '<p>' + esc(o.message) + '</p>' : '') + (o.body || '') + '</div>') +
                (buttons ? '<div class="bd-foot">' + buttons + '</div>' : '') +
                (o.keep ? '<button type="button" class="bd-keep" data-answer="">' + esc(o.keep) + '</button>' : '') + '</form>';
            document.body.appendChild(d);
            // hold(id) → true keeps the dialog open (for example the tutorial's Next).
            var finish = function (a) { if (a && o.hold && o.hold(a)) return; answer = a || null; d.close(); };
            d.addEventListener('click', function (e) {
                if (e.target === d) { finish(null); return; }          // the backdrop
                var b = e.target.closest('[data-answer]'); if (b && b.type !== 'submit') finish(b.getAttribute('data-answer'));
            });
            d.querySelector('form').addEventListener('submit', function (e) {
                e.preventDefault();
                var b = d.querySelector('button[type=submit]'); if (b && !b.disabled) finish(b.getAttribute('data-answer'));
            });
            d.addEventListener('keydown', function (e) { e.stopPropagation(); });   // no editor shortcuts underneath
            d.addEventListener('close', function () { d.remove(); resolve(answer); });
            d.showModal();
            if (o.stake) thumb(d.querySelector('canvas'), o.stake, 14);
            if (o.setup) o.setup(d, finish);
        });
    }
    // o.also = { title, text, run(name) }: a second way on, below the name field.
    function askName(o) {
        var name = null;
        return show({
            title: o.title, icon: o.icon || 'save',
            body: '<label class="bd-field">Plan name<input name="name" maxlength="80" autocomplete="off" required></label>' + (o.also ? '<button type="button" class="bd-also" data-answer="also">' + icon('download') +
                '<span><b>' + esc(o.also.title) + '</b><small>' + esc(o.also.text) + '</small></span><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>' : ''),
            buttons: [{ id: 'cancel', text: 'Cancel' }, { id: 'ok', text: o.ok || 'Save', kind: 'main', submit: true }],
            setup: function (d) {
                var i = d.querySelector('input'), b = d.querySelectorAll('[data-answer=ok], [data-answer=also]');
                var sync = function () { name = i.value.trim(); b.forEach(function (x) { x.disabled = !name; }); };
                i.value = o.value || ''; i.addEventListener('input', sync); sync(); i.focus(); i.select();
            }
        }).then(function (a) { if (a === 'also') o.also.run(name); return a === 'ok' ? name : null; });
    }
    function confirmDelete(title, message) {
        return show({ title: title, icon: 'trash', message: message, buttons: [{ id: 'cancel', text: 'Cancel' }, { id: 'ok', text: 'Delete', kind: 'red' }] }).then(function (a) { return a === 'ok'; });
    }

    window.FPUI = { icon: icon, glass: glass, thumb: thumb, show: show, askName: askName, confirmDelete: confirmDelete };
})();
