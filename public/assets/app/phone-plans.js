/*
 * Plans from the Android and iPhone apps, shown to the same signed-in user in Saved Plans.
 * They are read from the account (/api/v1/plans.php?phone=…) and never written back: the web editor
 * has one floor and fewer details than the apps, so a plan opened here is edited as a website copy.
 *
 * Two formats arrive (PlanStore.php): "native" (floors with rooms, walls, openings, furniture,
 * stickers; rooms own their walls) and "legacy" (floors with elements; angles in radians).
 */
(function () {
    'use strict';
    var api = null;   // FP.url needs app.js, which loads later on some pages
    function get(query) {
        api = api || FP.url('/api/v1/plans.php');
        return fetch(api + query, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) {
            if (!r.ok) throw new Error(r.status === 404 ? 'This plan is no longer in your account.' : 'Your phone’s plans could not be loaded.');
            return r.json();
        });
    }
    var num = function (v, d) { v = parseFloat(v); return isFinite(v) ? v : d; };
    var point = function (p) { var x = p && num(p.x, NaN), y = p && num(p.y, NaN); return isFinite(x) && isFinite(y) ? { x: x, y: y } : null; };
    var points = function (list) { return (Array.isArray(list) ? list : []).map(point).filter(Boolean); };
    var list = function (v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; };
    /** #rrggbb of an ARGB number drawn on white; 'none' for a fully transparent one. */
    function color(v, none) {
        if (typeof v !== 'number') return none;
        v = v >>> 0; var a = (v >>> 24) / 255; if (!a) return none;
        return '#' + [16, 8, 0].map(function (s) { return ('0' + Math.round(((v >>> s) & 255) * a + 255 * (1 - a)).toString(16)).slice(-2); }).join('');
    }
    // Furniture without a picture of its own: type or name → symbol.
    var TYPES = [['bed', 'bed-queen', 'Bed'], ['sofa|couch', 'sofa', 'Sofa'], ['bath ?tub', 'bathtub', 'Bathtub'], ['shower', 'shower', 'Shower'], ['toilet|wc', 'toilet', 'Toilet'], ['fridge|refrigerator', 'refrigerator', 'Refrigerator'],
        ['stove|cooker|oven', 'stove', 'Stove'], ['counter|cabinet', 'kitchen-line', 'Kitchen counter'], ['sink|basin', 'washbasin', 'Sink'], ['wardrobe|closet|shelf', 'wardrobe', 'Wardrobe'],
        ['desk', 'desk', 'Desk'], ['chair', 'armchair', 'Chair'], ['table', 'coffee-table', 'Table'], ['tv', 'tv', 'TV'], ['plant|tree', 'plant', 'Plant']];
    function generic(name, it) {
        var n = String(name || '').toLowerCase().replace(/_/g, ' ');
        if (/stair/.test(n)) return Object.assign(it, { cat: 'stairs', file: 'straight-stairs.svg', label: 'Stairs' });
        var t = TYPES.find(function (x) { return new RegExp('(^|[^a-z])(' + x[0] + ')').test(n); });
        Object.assign(it, { cat: 'template', file: (t ? t[1] : 'other') + '.svg', label: t ? t[2] : String(name || 'Item') });   // no such picture: drawn as a box
        if (t && t[1] === 'tv') { var w = it.w; it.w = it.h; it.h = w; it.rot += 90; }   // this symbol is drawn upright
        return it;
    }
    function item(id, c, w, h, rot, path, name, picture) {
        var it = { id: id, x: c.x, y: c.y, w: Math.max(1, Math.abs(w)), h: Math.max(1, Math.abs(h)), rot: ((rot % 360) + 360) % 360 }, s = path ? FPTemplates.symbol(path) : FPTemplates.symbolByName(picture);
        return s ? Object.assign(it, s, { label: name || s.label || 'Item' }) : generic(name, it);
    }

    /** The number of an app's floor picture: "…/floor_background/Asset 30.jpg" → 30. */
    function floorPic(path) { var m = /floor_background\/Asset (\d+)\.jpg$/i.exec(path || ''); return m ? +m[1] : null; }
    function sketches(l, c, w) { return l.map(function (s, i) { return { id: 'k' + i, pts: points(s.points), color: color(s[c], '#37474f'), w: Math.max(1, num(s[w], 4)) }; }).filter(function (s) { return s.pts.length >= 2; }); }

    function fromNative(plan, floor, name) {
        var index = {}, thick = num(plan.wallThicknessCm, 10), rooms = [];
        list(floor.rooms).forEach(function (r) {
            var pts = points(r.corners); if (pts.length < 3) return;
            index[r.id] = rooms.length;
            rooms.push({ id: 'r' + rooms.length, pts: pts, name: r.name || 'Room', color: color(r.floorColorArgb, '#e3f2fd'), t: Math.max(2, num((r.metadata || {}).wallThicknessCm, thick)) });
        });
        var made = FPTemplates.assemble(name, rooms), out = made.plan, own = {}, pic = floorPic(floor.backgroundAsset);
        if (pic) { out.floorPic = pic; out.rooms.forEach(function (r) { r.pic = pic; }); }
        list(floor.walls).forEach(function (w, i) {
            var a = point(w.start), b = point(w.end); if (!a || !b || Math.hypot(b.x - a.x, b.y - a.y) < 1) return;
            own[w.id] = { id: 'p' + i, x1: a.x, y1: a.y, x2: b.x, y2: b.y, t: Math.max(2, num(w.thicknessCm, thick)) }; out.walls.push(own[w.id]);
        });
        list(floor.openings).forEach(function (o, i) {
            var kind = /window/i.test(o.type) ? 'window' : 'door', width = Math.max(10, num(o.widthCm, 90)), at = num(o.positionRatio, .5);
            if (o.roomId != null) { if (o.roomId in index) made.place(index[o.roomId], Math.abs(parseInt(o.edgeIndex, 10) || 0), at, kind, width, 'o' + i); }
            else if (own[o.wallId]) out.openings.push({ id: 'o' + i, kind: kind, wall: own[o.wallId].id, t: at, w: width });
        });
        list(floor.furniture).forEach(function (f, i) { var c = point(f.center); if (c) out.items.push(item('f' + i, c, num(f.widthCm, 100), num(f.depthCm, 60), num(f.rotationDegrees, 0), null, f.type)); });
        list(floor.stickers).forEach(function (f, i) { var c = point(f.center); if (c) out.items.push(item('s' + i, c, num(f.widthCm, 100), num(f.heightCm, 100), num(f.rotationDeg, 0), f.assetPath, f.label)); });
        list(floor.labels).forEach(function (l, i) {
            var c = point(l.position); if (!c || !String(l.text || '').trim()) return;
            out.labels.push({ id: 'l' + i, x: c.x, y: c.y, text: String(l.text), size: Math.max(5, num(l.sizeCm, 30)), color: color(l.colorArgb, '#37474f'), bg: color(l.backgroundArgb, null), underline: { SINGLE: 1, DOUBLE: 2 }[l.underline] || 0 });
        });
        out.sketches = sketches(list(floor.sketches), 'colorArgb', 'strokeCm');
        return { plan: out, lost: 0 };
    }

    /** pictures: the iPhone app's own names of the pictures, by item id (its copy of the plan is under "ios"). */
    function fromLegacy(floor, name, pictures) {
        var all = list(floor.elements), deg = 180 / Math.PI, of = function (t) { return all.filter(function (e) { return e.type === t; }); };
        var made = FPTemplates.assemble(name, of('room').map(function (e, i) {
            return { id: 'r' + i, pts: points(e.vertices), name: e.name || 'Room', color: color(e.floorColor, '#e3f2fd'), t: num(e.wallThickness, 15) > .01 ? num(e.wallThickness, 15) : 0 };
        }).filter(function (r) { return r.pts.length >= 3; })), out = made.plan;
        of('room').forEach(function (e, i) { var pic = e.floorPattern === 'image' && floorPic(e.floorImagePath); if (pic) out.rooms.forEach(function (r) { if (r.id === 'r' + i) r.pic = pic; }); });
        var add = function (a, b, t) { if (Math.hypot(b.x - a.x, b.y - a.y) >= 1) out.walls.push({ id: 'p' + out.walls.length, x1: a.x, y1: a.y, x2: b.x, y2: b.y, t: Math.max(2, t) }); };
        of('wall').forEach(function (e) { var a = point(e.start), b = point(e.end); if (a && b) add(a, b, num(e.thickness, 6)); });
        of('arcWall').forEach(function (e) {                 // curved: short straight pieces
            var c = point(e.center), a = point(e.start), b = point(e.end), r = num(e.radius, 0), from = num(e.startAngle, 0), sweep = num(e.sweepAngle, 0), t = num(e.thickness, 6);
            if (!c || !r || !sweep) { if (a && b) add(a, b, t); return; }
            var n = Math.max(4, Math.min(24, Math.ceil(Math.abs(sweep) / .2))), at = function (i) { var g = from + sweep * i / n; return { x: c.x + r * Math.cos(g), y: c.y + r * Math.sin(g) }; };
            for (var i = 0; i < n; i++) add(at(i), at(i + 1), t);
        });
        all.forEach(function (e, i) {
            var c = point(e.position), path = e.svgPath || null; if (!c) return;
            if (e.type === 'door' || e.type === 'window') {
                var width = Math.max(10, Math.abs(num(e.width, 90))), best = null, dist = Infinity;
                out.walls.forEach(function (w) {
                    var dx = w.x2 - w.x1, dy = w.y2 - w.y1, t = Math.max(0, Math.min(1, ((c.x - w.x1) * dx + (c.y - w.y1) * dy) / (dx * dx + dy * dy))), d = Math.hypot(c.x - w.x1 - dx * t, c.y - w.y1 - dy * t);
                    if (d < dist) { dist = d; best = { w: w, t: t }; }
                });
                if (best && dist <= 20 + best.w.t / 2 + (e.type === 'door' ? 20 : 15)) {
                    var o = { id: 'o' + i, kind: e.type, wall: best.w.id, t: best.t, w: width };
                    if (e.type === 'door') {
                        // The app draws a door turned by its angle: hung on the left (right for "right"), opening upwards.
                        var g = num(e.angle, 0), L = Math.hypot(best.w.x2 - best.w.x1, best.w.y2 - best.w.y1), ux = (best.w.x2 - best.w.x1) / L, uy = (best.w.y2 - best.w.y1) / L;
                        o.flip = -Math.sin(g) * uy - Math.cos(g) * ux < 0;
                        o.hinge = (Math.cos(g) * ux + Math.sin(g) * uy) * (/right/i.test(e.swing) ? 1 : -1) > 0;
                    }
                    out.openings.push(o);
                }
                else if (path) out.items.push(item('i' + i, c, width, num(e.height, 20), num(e.angle, 0) * deg, path, e.type === 'door' ? 'Door' : 'Window'));
            } else if (e.type === 'basic' && path) out.items.push(item('i' + i, c, num(e.width, 100), num(e.height, 100), num(e.angle, 0) * deg, path, e.label));
            else if (e.type === 'furniture') out.items.push(item('i' + i, c, num(e.width, 100), num(e.depth, 60), num(e.rotation, 0) * deg, null, e.modelName, (pictures || {})[e.id]));
            else if (e.type === 'basic' && String(e.label || '').trim() && e.backgroundColor == null && e.backgroundPattern == null) {
                var rows = String(e.label).split('\n').length;
                out.labels.push({ id: 'l' + i, x: c.x, y: c.y, text: String(e.label).replace(/\s*\n\s*/g, ' '), size: num(e.fontSize, Math.min(200, Math.max(8, Math.abs(num(e.height, 40)) / (1.8 * rows)))), color: color(e.textColor, '#37474f'), bg: null, underline: 0 });
            }
        });
        out.sketches = sketches(of('freehandPath'), 'color', 'strokeWidth');
        return { plan: out, lost: 0 };
    }

    /** { floors: [names], convert(floor index) → { plan, lost: number of freehand drawings left out } } */
    function read(plan) {
        var floors = list(plan.floors), pictures = {};
        list((plan.ios || {}).floors).forEach(function (f) { list(f.furniture).forEach(function (i) { if (i.image) pictures[i.id] = i.image; }); });
        if (floors.length && !floors[0].elements) floors.sort(function (a, b) { return num(a.level, 0) - num(b.level, 0); });
        return {
            floors: floors.map(function (f, i) { return String(f.name || 'Floor ' + (i + 1)); }),
            convert: function (i) {
                var f = floors[i] || {}, name = (plan.name || 'Untitled plan') + (floors.length > 1 ? ' – ' + (f.name || 'Floor ' + (i + 1)) : '');
                return f.elements ? fromLegacy(f, name, pictures) : fromNative(plan, f, name);
            }
        };
    }
    window.FPPhone = {
        list: function () { return get('?phone=1').then(function (d) { return d.plans || []; }); },
        load: function (source, id) { return get('?phone=' + encodeURIComponent(source) + '&id=' + encodeURIComponent(id)).then(function (d) { return read(d.plan || {}); }); },
        read: read,
        /** The website copy's id for one floor of a phone plan. */
        copyId: function (source, id, floor) { return 'phone.' + source + '.' + floor + '.' + String(id).slice(-60); }
    };

    // ---------------------------------------------------------------- Saved Plans → From your phone
    document.addEventListener('DOMContentLoaded', function () {
        var box = document.getElementById('phone-plans'); if (!box || !window.FPAuth || !FPAuth.user()) return;
        var cards = box.querySelector('.plan-list'), note = box.querySelector('[data-phone-note]'), sort = document.getElementById('plan-sort'), plans = [], pictures = {}, queue = Promise.resolve();
        var key = function (p) { return p.source + '/' + p.id; };
        // Pictures are fetched one after another, only for cards that come into view.
        var seen = window.IntersectionObserver && new IntersectionObserver(function (entries) {
            entries.forEach(function (e) {
                if (!e.isIntersecting) return; seen.unobserve(e.target);
                var p = plans[+e.target.getAttribute('data-i')], c = e.target.querySelector('canvas'); if (!p) return;
                if (pictures[key(p)]) { FPUI.thumb(c, pictures[key(p)], 7); return; }
                queue = queue.then(function () { return FPPhone.load(p.source, p.id); }).then(function (r) { pictures[key(p)] = r.convert(0).plan; FPUI.thumb(c, pictures[key(p)], 7); }).catch(function () { /* the card works without */ });
            });
        });
        function render() {
            var by = sort ? sort.value : 'recent';
            plans.sort(function (a, b) { return by === 'name' ? (a.name || '').localeCompare(b.name || '') : (by === 'oldest' ? 1 : -1) * (a.modifiedAt || '').localeCompare(b.modifiedAt || ''); });
            cards.innerHTML = plans.map(function (p, i) {
                var meta = [p.source === 'ios' ? 'iPhone' : 'Android', p.floors > 1 ? p.floors + ' floors' : p.rooms + (p.rooms === 1 ? ' room' : ' rooms'), FP.relTime(p.modifiedAt)].join(' · ');
                return '<article class="plan-card" data-i="' + i + '"><a class="pc-main" href="' + FP.esc(FP.url('/app/editor?phone=' + p.source + '&id=' + encodeURIComponent(p.id))) + '"><span class="pc-pic"><canvas class="plan-pic" aria-hidden="true"></canvas></span><span class="pc-text"><h3>' + FP.esc(p.name || 'Untitled plan') + '</h3><span class="pc-meta">' + FP.esc(meta) + '</span></span></a></article>';
            }).join('');
            if (seen) cards.querySelectorAll('.plan-card').forEach(function (c) { seen.observe(c); });
        }
        FPPhone.list().then(function (l) {
            plans = l; box.hidden = false;
            note.textContent = plans.length ? 'Changes you make here are saved as a copy. The plan on your phone stays as it is.'
                : 'No plans from the apps yet. In the Android or iPhone app, sign in with this same account and turn on “Sync my plans”.';
            render(); if (sort) sort.addEventListener('change', render);
        }).catch(function (e) { box.hidden = false; note.textContent = e.message; });
    });
})();
