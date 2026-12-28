/* Floor Plan Designer — web editor (HTML5 canvas, no libraries).
 * World units are centimetres. Plans are saved with FPStore (browser storage). */
(function () {
    'use strict';
    var root = document.getElementById('editor');
    if (!root || !window.FPStore) return;

    // ------------------------------------------------------------------ state
    var settings = FP.settings();
    var SYMBOL_BASE = root.getAttribute('data-symbols-base');
    var LIBRARY = JSON.parse(root.getAttribute('data-library') || '[]');
    var canvas = document.getElementById('canvas');
    var ctx = canvas.getContext('2d');
    var dpr = window.devicePixelRatio || 1;
    var W = 0, H = 0;
    var view = { x: 0, y: 0, s: 0.5 };          // screen = world * s + (x, y)
    var plan = blankPlan();
    var tool = 'select';
    var sel = null;                               // { type, id }
    var undoStack = [], redoStack = [];
    var draft = null;                             // in-progress drawing
    var hoverPt = null;                           // snapped world point under cursor
    var hoverRaw = null;
    var pendingSymbol = null;                     // library item to place
    var drag = null;                              // active drag op
    var pointers = new Map();
    var pinch = null;
    var spaceDown = false;
    var images = {};
    var saveTimer = null, savedOnce = false;
    var SYMBOL_SCALE = 2.5;
    var COLORS = ['#e3f2fd', '#e8f5e9', '#fff3e0', '#fce4ec', '#ede7f6', '#e0f7fa', '#f1f8e9', '#eceff1'];

    function blankPlan() {
        return { version: 1, name: 'Untitled plan', walls: [], rooms: [], openings: [], items: [], labels: [], dims: [], sketches: [] };
    }
    function normalizePlan(p) { return FPStore.normalize(Object.assign(blankPlan(), p)); }
    function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

    // ------------------------------------------------------------------ geometry
    function toWorld(sx, sy) { return { x: (sx - view.x) / view.s, y: (sy - view.y) / view.s }; }
    function toScreen(x, y) { return { x: x * view.s + view.x, y: y * view.s + view.y }; }
    function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
    function wallA(w) { return { x: w.x1, y: w.y1 }; }
    function wallB(w) { return { x: w.x2, y: w.y2 }; }
    function wallLen(w) { return Math.hypot(w.x2 - w.x1, w.y2 - w.y1); }
    function projT(p, a, b) {
        var dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
        if (!l2) return 0;
        return Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    }
    function distToSeg(p, a, b) {
        var t = projT(p, a, b);
        return dist(p, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
    function pointInPoly(p, pts) {
        var inside = false;
        for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            var a = pts[i], b = pts[j];
            if (((a.y > p.y) !== (b.y > p.y)) && (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x)) inside = !inside;
        }
        return inside;
    }
    function polyArea(pts) {
        var s = 0;
        for (var i = 0; i < pts.length; i++) { var a = pts[i], b = pts[(i + 1) % pts.length]; s += a.x * b.y - b.x * a.y; }
        return Math.abs(s) / 2;
    }
    function centroid(pts) {
        var x = 0, y = 0; pts.forEach(function (p) { x += p.x; y += p.y; });
        return { x: x / pts.length, y: y / pts.length };
    }
    // Where a room's name is easiest to read (Room.labelPoint in the Android app): the middle, or
    // the roomiest spot when a wall or furniture is there.
    function labelPoint(r) {
        var pts = r.pts, xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
        var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
        var things = plan.items.map(function (i) {
            var a = (i.rot || 0) * Math.PI / 180, cs = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
            var hw = (i.w * cs + i.h * sn) / 2, hh = (i.w * sn + i.h * cs) / 2;
            return { x0: i.x - hw, x1: i.x + hw, y0: i.y - hh, y1: i.y + hh };
        }).filter(function (t) { return t.x1 > x0 && t.x0 < x1 && t.y1 > y0 && t.y0 < y1; });
        var mid = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
        if (pts.length <= 4 && !things.length && pointInPoly(mid, pts)) return mid;
        var space = function (p) {
            if (!pointInPoly(p, pts)) return -1;
            var least = Infinity;
            pts.forEach(function (a, i) {
                var b = pts[(i + 1) % pts.length], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
                var t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
                least = Math.min(least, Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t));
            });
            // A name needs more room to its sides than above and below.
            things.forEach(function (o) { least = Math.min(least, Math.hypot(Math.max(o.x0 - p.x, 0, p.x - o.x1), Math.max(o.y0 - p.y, 0, p.y - o.y1) * 1.6)); });
            return least;
        };
        var best = mid, most = -Infinity, N = 16;
        for (var i = 1; i < N; i++) for (var j = 1; j < N; j++) {
            var p = { x: x0 + (x1 - x0) * i / N, y: y0 + (y1 - y0) * j / N }, s = space(p);
            if (s > most) { most = s; best = p; }
        }
        return space(mid) >= most * .6 ? mid : best;
    }
    function rotPt(p, c, deg) {
        var r = deg * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
        var dx = p.x - c.x, dy = p.y - c.y;
        return { x: c.x + dx * cs - dy * sn, y: c.y + dx * sn + dy * cs };
    }

    // ------------------------------------------------------------------ units
    function fmtLen(cm) {
        if (settings.units === 'imperial') {
            var inches = cm / 2.54, ft = Math.floor(inches / 12), inch = Math.round(inches - ft * 12);
            if (inch === 12) { ft += 1; inch = 0; }
            return ft + "' " + inch + '"';
        }
        return cm < 100 ? Math.round(cm) + ' cm' : (cm / 100).toFixed(2) + ' m';
    }
    function fmtArea(cm2) {
        return settings.units === 'imperial' ? (cm2 / 929.0304).toFixed(1) + ' ft²' : (cm2 / 10000).toFixed(2) + ' m²';
    }
    function lenInputUnit() { return settings.units === 'imperial' ? 'in' : 'cm'; }
    function toInputLen(cm) { return settings.units === 'imperial' ? +(cm / 2.54).toFixed(1) : Math.round(cm * 10) / 10; }
    function fromInputLen(v) { var n = parseFloat(v); if (!(n > 0)) return null; return settings.units === 'imperial' ? n * 2.54 : n; }

    // ------------------------------------------------------------------ snapping
    function snap(p, excludeWallId) {
        var tol = 14 / view.s, best = null, bd = tol;
        plan.walls.forEach(function (w) {
            if (Array.isArray(excludeWallId) ? excludeWallId.indexOf(w.id) >= 0 : w.id === excludeWallId) return;
            [wallA(w), wallB(w)].forEach(function (e) { var d = dist(p, e); if (d < bd) { bd = d; best = { x: e.x, y: e.y }; } });
        });
        if (draft && draft.kind === 'wall') draft.pts.forEach(function (e) { var d = dist(p, e); if (d < bd) { bd = d; best = { x: e.x, y: e.y }; } });
        if (best) return best;
        if (settings.snap) {
            var g = 10;
            return { x: Math.round(p.x / g) * g, y: Math.round(p.y / g) * g };
        }
        return { x: p.x, y: p.y };
    }
    // Keep a drawn segment straight when Shift is held (0/45/90°).
    function constrain(from, p, ev) {
        if (!ev || !ev.shiftKey || !from) return p;
        var dx = p.x - from.x, dy = p.y - from.y, ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), l = Math.hypot(dx, dy);
        return { x: from.x + Math.cos(ang) * l, y: from.y + Math.sin(ang) * l };
    }

    // ------------------------------------------------------------------ undo / save
    function record() { undoStack.push(JSON.stringify(plan)); if (undoStack.length > 150) undoStack.shift(); redoStack = []; updateButtons(); }
    function changed() { scheduleSave(); render(); queueInfo(); }
    // Snapshots taken before the first save have no id: keep the current identity so an
    // undo/redo never turns the open plan into a new one.
    function restore(json) {
        var keep = { id: plan.id, createdAt: plan.createdAt, name: plan.name };
        plan = JSON.parse(json);
        if (keep.id) { plan.id = keep.id; plan.createdAt = keep.createdAt; plan.name = keep.name; }
    }
    function undo() {
        if (!undoStack.length) return;
        redoStack.push(JSON.stringify(plan)); restore(undoStack.pop());
        sel = null; draft = null; showProps(); updateButtons(); changed();
    }
    function redo() {
        if (!redoStack.length) return;
        undoStack.push(JSON.stringify(plan)); restore(redoStack.pop());
        sel = null; draft = null; showProps(); updateButtons(); changed();
    }
    function updateButtons() {
        root.querySelectorAll('[data-cmd=undo]').forEach(function (b) { b.disabled = !undoStack.length; });
        root.querySelectorAll('[data-cmd=redo]').forEach(function (b) { b.disabled = !redoStack.length; });
    }
    function isEmpty() { return !(plan.walls.length || plan.rooms.length || plan.items.length || plan.labels.length || plan.dims.length || plan.sketches.length); }
    var saveState = document.getElementById('save-state');
    function setSaveState(state, text) { saveState.textContent = text; saveState.parentNode.setAttribute('data-state', state); }
    // Saving needs an account. While signed out, the drawing is kept as a draft in this tab
    // (sessionStorage) and saved to the account as soon as the user signs in.
    var DRAFT_KEY = 'fpd_draft';
    function readName() { plan.name = (document.getElementById('plan-name').value || '').trim() || 'Untitled plan'; }
    function keepDraft() { readName(); try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(plan)); } catch (e) { /* ignore */ } }
    var leavingWithDraft = false;                  // going to the 3D view with the draft kept in this tab
    function scheduleSave() {
        if (isEmpty() && !savedOnce) { setSaveState('new', 'Not saved yet'); return; }
        if (!FPAuth.user()) { keepDraft(); setSaveState('signin', 'Sign in to save'); return; }
        setSaveState('saving', 'Saving…');
        clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 700);
    }
    function saveNow() {
        clearTimeout(saveTimer); saveTimer = null;
        if (!FPAuth.user()) { keepDraft(); FPAuth.require(saveNow, 'Sign in to save this plan to your account. Your drawing stays here while you sign in.'); return false; }
        readName();
        var saved = FPStore.save(plan);
        if (!saved) { setSaveState('error', 'Could not save'); return false; }
        try { sessionStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ }
        plan = saved; savedOnce = true;
        if (!/[?&]plan=/.test(location.search)) { try { history.replaceState(null, '', location.pathname + '?plan=' + encodeURIComponent(plan.id)); } catch (e) { /* ignore */ } }
        setSaveState('saved', 'Saved · ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        return true;
    }
    window.addEventListener('beforeunload', function (ev) {
        if (saveTimer) saveNow();
        // Signed out with an unsaved drawing: ask before leaving the page.
        if (!FPAuth.user() && !isEmpty() && !savedOnce && !leavingWithDraft) { ev.preventDefault(); ev.returnValue = ''; }
    });
    document.addEventListener('fpd:flush', function () { if (saveTimer) saveNow(); });
    document.addEventListener('fpd:auth', function () { if (!isEmpty() || savedOnce) saveNow(); });

    // ------------------------------------------------------------------ symbols
    function symbolImg(cat, file) {
        var key = cat + '/' + file;
        if (!images[key]) {
            var img = new Image();
            img.onload = function () { render(); };
            img.src = SYMBOL_BASE + key;
            images[key] = img;
        }
        return images[key];
    }

    // ------------------------------------------------------------------ rendering
    function resize() {
        var r = canvas.getBoundingClientRect();
        W = r.width; H = r.height; dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        render();
    }

    var FLOOR_CM = 400;
    function drawPlan(c, v, opts) {
        // c: context, v: view {x,y,s}, opts: {grid, selection, dims}
        var S = function (x, y) { return { x: x * v.s + v.x, y: y * v.s + v.y }; };
        var k = opts.k || 1; // text/line scale (bigger for high-resolution exports)
        // grid
        if (opts.grid) {
            var step = 10; while (step * v.s < 8) step *= 5;
            var tl = { x: -v.x / v.s, y: -v.y / v.s }, br = { x: (opts.w - v.x) / v.s, y: (opts.h - v.y) / v.s };
            c.lineWidth = 1;
            for (var gx = Math.floor(tl.x / step) * step; gx <= br.x; gx += step) {
                var major = Math.round(gx) % (step * 10) === 0;
                c.strokeStyle = major ? '#c9d6e3' : '#edf1f5';
                var sx = Math.round(gx * v.s + v.x) + .5; c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx, opts.h); c.stroke();
            }
            for (var gy = Math.floor(tl.y / step) * step; gy <= br.y; gy += step) {
                var majorY = Math.round(gy) % (step * 10) === 0;
                c.strokeStyle = majorY ? '#c9d6e3' : '#edf1f5';
                var sy = Math.round(gy * v.s + v.y) + .5; c.beginPath(); c.moveTo(0, sy); c.lineTo(opts.w, sy); c.stroke();
            }
        }
        // rooms
        plan.rooms.forEach(function (r) {
            if (r.pts.length < 3) return;
            c.beginPath(); r.pts.forEach(function (p, i) { var q = S(p.x, p.y); if (i) c.lineTo(q.x, q.y); else c.moveTo(q.x, q.y); }); c.closePath();
            c.fillStyle = r.color || COLORS[0]; c.fill();
            var pic = r.pic && symbolImg('../floors', r.pic + '.jpg');
            if (pic && pic.complete && pic.naturalWidth) {      // repeated every 4 m; moves and zooms with the plan
                var tile = c.createPattern(pic, 'repeat'), z = FLOOR_CM * v.s / pic.naturalWidth;
                tile.setTransform(new DOMMatrix([z, 0, 0, FLOOR_CM * v.s / pic.naturalHeight, v.x, v.y])); c.fillStyle = tile; c.fill();
            }
            if (opts.selection && sel && sel.type === 'room' && sel.id === r.id) { c.strokeStyle = '#1e88e5'; c.setLineDash([6, 4]); c.lineWidth = 2; c.stroke(); c.setLineDash([]); }
        });
        // walls
        c.lineCap = 'square';
        plan.walls.forEach(function (w) {
            var a = S(w.x1, w.y1), b = S(w.x2, w.y2);
            c.strokeStyle = '#37474f'; c.lineWidth = Math.max(2, w.t * v.s);
            c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        });
        c.lineCap = 'butt';
        // openings
        plan.openings.forEach(function (o) {
            var w = plan.walls.find(function (x) { return x.id === o.wall; }); if (!w) return;
            var L = wallLen(w); if (!L) return;
            var ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L, nx = -uy, ny = ux;
            var cx = w.x1 + (w.x2 - w.x1) * o.t, cy = w.y1 + (w.y2 - w.y1) * o.t, hw = o.w / 2;
            var p1 = S(cx - ux * hw, cy - uy * hw), p2 = S(cx + ux * hw, cy + uy * hw);
            c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(2, w.t * v.s) + 2;
            c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.stroke();
            var isSel = opts.selection && sel && sel.type === 'opening' && sel.id === o.id;
            c.strokeStyle = isSel ? '#1e88e5' : '#37474f'; c.lineWidth = (isSel ? 2 : 1.4) * k;
            if (o.kind === 'window') {
                var off = w.t / 2;
                [-off, 0, off].forEach(function (k) {
                    var q1 = S(cx - ux * hw + nx * k, cy - uy * hw + ny * k), q2 = S(cx + ux * hw + nx * k, cy + uy * hw + ny * k);
                    c.beginPath(); c.moveTo(q1.x, q1.y); c.lineTo(q2.x, q2.y); c.stroke();
                });
            } else {
                var side = o.flip ? -1 : 1, hingeSign = o.hinge ? -1 : 1;
                var hx = cx - ux * hw * hingeSign, hy = cy - uy * hw * hingeSign;
                var leaf = S(hx + nx * o.w * side, hy + ny * o.w * side), hinge = S(hx, hy);
                c.beginPath(); c.moveTo(hinge.x, hinge.y); c.lineTo(leaf.x, leaf.y); c.stroke();
                var start = Math.atan2(ny * side, nx * side), end = Math.atan2(uy * hingeSign, ux * hingeSign);
                var diff = end - start; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
                c.setLineDash([4 * k, 3 * k]); c.beginPath(); c.arc(hinge.x, hinge.y, o.w * v.s, start, start + diff, diff < 0); c.stroke(); c.setLineDash([]);
            }
        });
        // items
        plan.items.forEach(function (it) {
            var img = symbolImg(it.cat, it.file), ctr = S(it.x, it.y);
            c.save(); c.translate(ctr.x, ctr.y); c.rotate((it.rot || 0) * Math.PI / 180);
            var w = it.w * v.s, h = it.h * v.s;
            if (img.complete && img.naturalWidth) c.drawImage(img, -w / 2, -h / 2, w, h);
            else { c.strokeStyle = '#90a4ae'; c.strokeRect(-w / 2, -h / 2, w, h); }
            if (opts.selection && sel && sel.type === 'item' && sel.id === it.id) {
                c.strokeStyle = '#1e88e5'; c.setLineDash([5, 4]); c.lineWidth = 1.5; c.strokeRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6); c.setLineDash([]);
            }
            c.restore();
        });
        // room names + areas; 'taken' keeps the wall lengths off them
        var taken = [];
        plan.rooms.forEach(function (r) {
            if (r.pts.length < 3) return;
            var at = labelPoint(r), ce = S(at.x, at.y);
            var fs = Math.max(10, Math.min(18, 22 * v.s / 0.5)) * k;
            c.textAlign = 'center'; c.textBaseline = 'middle';
            var rxs = r.pts.map(function (q) { return q.x; }), rx0 = Math.min.apply(null, rxs), rx1 = Math.max.apply(null, rxs), maxW = Math.max(20, (rx1 - rx0) * v.s - 10 * k);
            c.lineJoin = 'round'; c.lineWidth = 3 * k; c.strokeStyle = 'rgba(255,255,255,.8)';
            (opts.areas === false ? [[r.name || 'Room', '700 ' + fs, '#0b1b2b', 0]] : [[r.name || 'Room', '700 ' + fs, '#0b1b2b', -.6], [fmtArea(polyArea(r.pts)), '600 ' + (fs * .78), '#5f6368', .6]]).forEach(function (line) {
                c.font = line[1] + 'px Inter, sans-serif'; c.fillStyle = line[2];
                // Beside furniture the name may sit near a wall: keep all of it inside the room.
                var half = Math.min(maxW, c.measureText(line[0]).width) / 2 + 5 * k, lx = Math.max(S(rx0, 0).x + half, Math.min(S(rx1, 0).x - half, ce.x));
                taken.push({ x0: lx - half, x1: lx + half, y0: ce.y + fs * (line[3] - .55), y1: ce.y + fs * (line[3] + .55) });
                c.strokeText(line[0], lx, ce.y + fs * line[3], maxW); c.fillText(line[0], lx, ce.y + fs * line[3], maxW);
            });
        });
        // wall lengths
        if (opts.dims) {
            c.font = '600 ' + (11 * k) + 'px Inter, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
            plan.walls.forEach(function (w) {
                var L = wallLen(w); if (L * v.s < 40 * k) return;
                var ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L, nx = -uy, ny = ux;
                var off = w.t / 2 + 16 * k / v.s, txt = fmtLen(L), tw = c.measureText(txt).width + 8 * k;
                // The middle of the wall, or another clear spot along it on either side. With none
                // left the length is not drawn: zooming in makes room for it.
                var bw = (Math.abs(ux) * tw + Math.abs(uy) * 16 * k) / 2, bh = (Math.abs(uy) * tw + Math.abs(ux) * 16 * k) / 2, m = null;
                [.5, .35, .65, .2, .8].some(function (t) {
                    return [1, -1].some(function (side) {
                        var q = S(w.x1 + (w.x2 - w.x1) * t + nx * off * side, w.y1 + (w.y2 - w.y1) * t + ny * off * side);
                        var box = { x0: q.x - bw, x1: q.x + bw, y0: q.y - bh, y1: q.y + bh };
                        if (taken.some(function (o) { return o.x0 < box.x1 && o.x1 > box.x0 && o.y0 < box.y1 && o.y1 > box.y0; })) return false;
                        taken.push(box); m = q; return true;
                    });
                });
                if (!m) return;
                var ang = Math.atan2(uy, ux); if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI;
                c.save(); c.translate(m.x, m.y); c.rotate(ang);
                c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(-tw / 2, -8 * k, tw, 16 * k);
                c.fillStyle = '#1565c0'; c.fillText(txt, 0, 0); c.restore();
            });
        }
        // freehand drawings
        plan.sketches.forEach(function (s) {
            drawSketch(c, s, S, v.s);
            if (opts.selection && sel && sel.type === 'sketch' && sel.id === s.id) { c.save(); c.setLineDash([5, 4]); drawSketch(c, { pts: s.pts, w: 1.5 / v.s, color: '#1e88e5' }, S, v.s); c.restore(); }
        });
        // measurement lines
        plan.dims.forEach(function (d) {
            var a = S(d.x1, d.y1), b = S(d.x2, d.y2);
            var isSel = opts.selection && sel && sel.type === 'dim' && sel.id === d.id;
            drawDimLine(c, a, b, fmtLen(Math.hypot(d.x2 - d.x1, d.y2 - d.y1)), isSel ? '#1e88e5' : '#d32f2f', k);
        });
        // labels
        plan.labels.forEach(function (l) {
            var p = S(l.x, l.y), fs = Math.max(8, l.size * v.s);
            c.font = '700 ' + fs + 'px Inter, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
            var lw = c.measureText(l.text).width;
            if (l.bg) {
                var px = fs * .38, py = fs * .24;
                c.fillStyle = l.bg; c.beginPath();
                if (c.roundRect) c.roundRect(p.x - lw / 2 - px, p.y - fs / 2 - py, lw + px * 2, fs + py * 2, fs * .2); else c.rect(p.x - lw / 2 - px, p.y - fs / 2 - py, lw + px * 2, fs + py * 2);
                c.fill();
            }
            c.fillStyle = l.color || '#0b1b2b'; c.fillText(l.text, p.x, p.y);
            for (var u = 0; u < Math.min(2, l.underline || 0); u++) c.fillRect(p.x - lw / 2, p.y + fs * (.5 + u * .13), lw, Math.max(1, fs * .055));
            if (opts.selection && sel && sel.type === 'label' && sel.id === l.id) {
                var tw = c.measureText(l.text).width; c.strokeStyle = '#1e88e5'; c.setLineDash([4, 3]); c.strokeRect(p.x - tw / 2 - 4, p.y - fs / 2 - 3, tw + 8, fs + 6); c.setLineDash([]);
            }
        });
        // selected wall: highlight + endpoint handles
        if (opts.selection && sel && sel.type === 'wall') {
            var w = getWall(sel.id);
            if (w) {
                var a = S(w.x1, w.y1), b = S(w.x2, w.y2);
                c.strokeStyle = 'rgba(30,136,229,.55)'; c.lineWidth = Math.max(4, w.t * v.s) + 6; c.lineCap = 'round';
                c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.lineCap = 'butt';
                [a, b].forEach(function (q) { c.fillStyle = '#fff'; c.strokeStyle = '#1e88e5'; c.lineWidth = 2; c.beginPath(); c.arc(q.x, q.y, 7, 0, Math.PI * 2); c.fill(); c.stroke(); });
            }
        }
    }

    function drawSketch(c, s, S, scale) {
        c.strokeStyle = s.color; c.lineWidth = Math.max(1.5, s.w * scale); c.lineCap = c.lineJoin = 'round'; c.beginPath();
        s.pts.forEach(function (p, i) {
            var q = S(p.x, p.y); if (!i) { c.moveTo(q.x, q.y); return; }
            var o = s.pts[i + 1], n = o && S(o.x, o.y);          // curves through the middles, so it looks drawn by hand
            if (n) c.quadraticCurveTo(q.x, q.y, (q.x + n.x) / 2, (q.y + n.y) / 2); else c.lineTo(q.x, q.y);
        });
        c.stroke(); c.lineCap = 'butt'; c.lineJoin = 'miter';
    }
    function drawDimLine(c, a, b, txt, color, k) {
        k = k || 1;
        c.strokeStyle = color; c.fillStyle = color; c.lineWidth = 1.5 * k;
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        var ang = Math.atan2(b.y - a.y, b.x - a.x), nx = -Math.sin(ang) * 7 * k, ny = Math.cos(ang) * 7 * k;
        [a, b].forEach(function (q) { c.beginPath(); c.moveTo(q.x - nx, q.y - ny); c.lineTo(q.x + nx, q.y + ny); c.stroke(); });
        var m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ta = ang; if (ta > Math.PI / 2 || ta < -Math.PI / 2) ta += Math.PI;
        c.save(); c.translate(m.x, m.y); c.rotate(ta); c.font = '700 ' + (12 * k) + 'px Inter, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'bottom';
        var tw = c.measureText(txt).width + 8 * k; c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(-tw / 2, -18 * k, tw, 16 * k); c.fillStyle = color; c.fillText(txt, 0, -3 * k); c.restore();
    }

    function render() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
        drawPlan(ctx, view, { grid: settings.grid, selection: true, dims: settings.dimensions, w: W, h: H });
        drawDraft();
        drawRulers();
        document.getElementById('zoom-label').textContent = Math.round(view.s / 0.5 * 100) + '%';
    }

    // Rulers along the top and left edges, in metres or feet, with the pointer position marked.
    var RS = 22;
    function rulerStep() {
        var steps = settings.units === 'imperial' ? [30.48, 60.96, 152.4, 304.8, 609.6, 1524, 3048, 6096] : [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
        for (var i = 0; i < steps.length; i++) if (steps[i] * view.s >= 56) return steps[i];
        return steps[steps.length - 1];
    }
    function rulerLabel(v) {
        var n = settings.units === 'imperial' ? Math.round(v / 30.48) : +(v / 100).toFixed(2);
        if (n === 0) return settings.units === 'imperial' ? "0'" : '0 m';
        return (n < 0 ? '−' : '') + Math.abs(n) + (settings.units === 'imperial' ? "'" : '');
    }
    function drawRulers() {
        var c = ctx, step = rulerStep(), minor = step / 5, x, y, v;
        c.save();
        c.fillStyle = 'rgba(247,249,252,.96)'; c.fillRect(0, 0, W, RS); c.fillRect(0, 0, RS, H);
        c.strokeStyle = '#d5dce4'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(0, RS + .5); c.lineTo(W, RS + .5); c.moveTo(RS + .5, 0); c.lineTo(RS + .5, H); c.stroke();
        c.fillStyle = '#6b7684'; c.font = '600 10px Inter, sans-serif'; c.textBaseline = 'middle';
        c.strokeStyle = '#a7b2be';
        var w0 = toWorld(RS, RS), w1 = toWorld(W, H);
        c.beginPath();
        for (v = Math.floor(w0.x / minor) * minor; v <= w1.x; v += minor) {
            x = Math.round(v * view.s + view.x) + .5; if (x < RS) continue;
            var major = Math.abs(v / step - Math.round(v / step)) < 1e-6;
            c.moveTo(x, RS); c.lineTo(x, major ? 4 : RS - 5);
            if (major) { c.textAlign = 'left'; c.fillText(rulerLabel(Math.round(v / step) * step), x + 3, 9); }
        }
        for (v = Math.floor(w0.y / minor) * minor; v <= w1.y; v += minor) {
            y = Math.round(v * view.s + view.y) + .5; if (y < RS) continue;
            var majorY = Math.abs(v / step - Math.round(v / step)) < 1e-6;
            c.moveTo(RS, y); c.lineTo(majorY ? 4 : RS - 5, y);
            if (majorY) { c.save(); c.translate(9, y + 3); c.rotate(-Math.PI / 2); c.textAlign = 'right'; c.fillText(rulerLabel(Math.round(v / step) * step), 0, 0); c.restore(); }
        }
        c.stroke();
        if (hoverRaw) {
            var hp = toScreen(hoverPt ? hoverPt.x : hoverRaw.x, hoverPt ? hoverPt.y : hoverRaw.y);
            c.fillStyle = '#1e88e5';
            if (hp.x > RS) c.fillRect(Math.round(hp.x) - 1, 0, 2, RS);
            if (hp.y > RS) c.fillRect(0, Math.round(hp.y) - 1, RS, 2);
        }
        c.fillStyle = '#eef2f6'; c.fillRect(0, 0, RS, RS);
        c.restore();
    }

    function drawDraft() {
        var c = ctx;
        if (draft && draft.kind === 'wall') {
            c.strokeStyle = '#37474f'; c.lineCap = 'square'; c.lineWidth = Math.max(2, settings.wallThickness * view.s);
            for (var i = 1; i < draft.pts.length; i++) { var a = toScreen(draft.pts[i - 1].x, draft.pts[i - 1].y), b = toScreen(draft.pts[i].x, draft.pts[i].y); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
            c.lineCap = 'butt';
            if (hoverPt && draft.pts.length) {
                var last = draft.pts[draft.pts.length - 1], la = toScreen(last.x, last.y), lb = toScreen(hoverPt.x, hoverPt.y);
                c.strokeStyle = 'rgba(30,136,229,.75)'; c.lineWidth = Math.max(2, settings.wallThickness * view.s);
                c.beginPath(); c.moveTo(la.x, la.y); c.lineTo(lb.x, lb.y); c.stroke();
                drawDimLine(c, { x: la.x, y: la.y - 22 }, { x: lb.x, y: lb.y - 22 }, fmtLen(dist(last, hoverPt)), '#1565c0');
            }
            draft.pts.forEach(function (p, i) { var q = toScreen(p.x, p.y); c.fillStyle = i === 0 ? '#ff9800' : '#1e88e5'; c.beginPath(); c.arc(q.x, q.y, i === 0 ? 7 : 5, 0, Math.PI * 2); c.fill(); });
        }
        if (draft && (draft.kind === 'room' || draft.kind === 'dim') && draft.b) {
            var a1 = toScreen(draft.a.x, draft.a.y), b1 = toScreen(draft.b.x, draft.b.y);
            if (draft.kind === 'room') {
                c.fillStyle = 'rgba(33,150,243,.12)'; c.strokeStyle = '#1e88e5'; c.lineWidth = 2;
                c.fillRect(Math.min(a1.x, b1.x), Math.min(a1.y, b1.y), Math.abs(b1.x - a1.x), Math.abs(b1.y - a1.y));
                c.strokeRect(Math.min(a1.x, b1.x), Math.min(a1.y, b1.y), Math.abs(b1.x - a1.x), Math.abs(b1.y - a1.y));
                var wcm = Math.abs(draft.b.x - draft.a.x), hcm = Math.abs(draft.b.y - draft.a.y);
                c.font = '700 13px Inter, sans-serif'; c.fillStyle = '#1565c0'; c.textAlign = 'center'; c.textBaseline = 'middle';
                c.fillText(fmtLen(wcm) + ' × ' + fmtLen(hcm), (a1.x + b1.x) / 2, (a1.y + b1.y) / 2);
            } else drawDimLine(c, a1, b1, fmtLen(dist(draft.a, draft.b)), '#d32f2f');
        }
        if (draft && draft.kind === 'free') drawSketch(c, { pts: draft.pts, color: sketchStyle.color, w: sketchStyle.w }, toScreen, view.s);
        if (draft && draft.kind === 'shape' && draft.b) {
            var sp = shapePoints(wallShape, draft.a, draft.b); c.strokeStyle = 'rgba(30,136,229,.75)'; c.lineWidth = Math.max(2, (wallShape === 'thin' ? THIN : settings.wallThickness) * view.s); c.beginPath();
            sp.pts.forEach(function (q, i) { var z = toScreen(q.x, q.y); c[i ? 'lineTo' : 'moveTo'](z.x, z.y); }); if (sp.closed) c.closePath(); c.stroke();
            var da = toScreen(draft.a.x, draft.a.y), db = toScreen(draft.b.x, draft.b.y); c.font = '700 13px Inter, sans-serif'; c.fillStyle = '#1565c0'; c.textAlign = 'center'; c.textBaseline = 'middle';
            c.fillText(sp.closed ? fmtLen(Math.abs(draft.b.x - draft.a.x)) + ' × ' + fmtLen(Math.abs(draft.b.y - draft.a.y)) : fmtLen(dist(draft.a, draft.b)), (da.x + db.x) / 2, Math.min(da.y, db.y) - 18);
        }
        // opening preview
        if ((tool === 'door' || tool === 'window') && hoverRaw) {
            var hit = nearestWall(hoverRaw, 30 / view.s);
            if (hit) {
                var w = hit.wall, L = wallLen(w), ow = Math.min(tool === 'door' ? 90 : 120, L - 10);
                var ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L, cx = w.x1 + (w.x2 - w.x1) * hit.t, cy = w.y1 + (w.y2 - w.y1) * hit.t;
                var p1 = toScreen(cx - ux * ow / 2, cy - uy * ow / 2), p2 = toScreen(cx + ux * ow / 2, cy + uy * ow / 2);
                c.strokeStyle = 'rgba(30,136,229,.8)'; c.lineWidth = Math.max(4, w.t * view.s) + 2;
                c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.stroke();
            }
        }
        // library placement preview
        if (tool === 'furniture' && pendingSymbol && hoverPt) {
            var img = symbolImg(pendingSymbol.cat, pendingSymbol.file), ctr = toScreen(hoverPt.x, hoverPt.y), ww = pendingSymbol.w * view.s, hh = pendingSymbol.h * view.s;
            c.globalAlpha = .6; if (img.complete && img.naturalWidth) c.drawImage(img, ctr.x - ww / 2, ctr.y - hh / 2, ww, hh); c.globalAlpha = 1;
        }
        // snap cursor
        if (hoverPt && tool !== 'select' && tool !== 'pan' && tool !== 'draw') {
            var hp = toScreen(hoverPt.x, hoverPt.y);
            c.strokeStyle = '#1e88e5'; c.lineWidth = 1.5; c.beginPath(); c.arc(hp.x, hp.y, 5, 0, Math.PI * 2); c.stroke();
        }
    }

    // ------------------------------------------------------------------ lookup / hit testing
    function getWall(id) { return plan.walls.find(function (w) { return w.id === id; }); }
    function find(type, id) {
        var list = { wall: plan.walls, room: plan.rooms, opening: plan.openings, item: plan.items, label: plan.labels, dim: plan.dims, sketch: plan.sketches }[type];
        return list ? list.find(function (x) { return x.id === id; }) : null;
    }
    function nearestWall(p, maxD) {
        var best = null;
        plan.walls.forEach(function (w) {
            var d = distToSeg(p, wallA(w), wallB(w));
            if (d <= maxD + w.t / 2 && (!best || d < best.d)) best = { wall: w, d: d, t: projT(p, wallA(w), wallB(w)) };
        });
        return best;
    }
    function hitTest(p) {
        var tol = 8 / view.s, i;
        for (i = plan.labels.length - 1; i >= 0; i--) {
            var l = plan.labels[i]; ctx.font = '700 ' + (l.size * view.s) + 'px Inter, sans-serif';
            var tw = ctx.measureText(l.text).width / view.s;
            if (Math.abs(p.x - l.x) <= tw / 2 + tol && Math.abs(p.y - l.y) <= l.size / 2 + tol) return { type: 'label', id: l.id };
        }
        for (i = plan.items.length - 1; i >= 0; i--) {
            var it = plan.items[i], q = rotPt(p, { x: it.x, y: it.y }, -(it.rot || 0));
            if (Math.abs(q.x - it.x) <= it.w / 2 && Math.abs(q.y - it.y) <= it.h / 2) return { type: 'item', id: it.id };
        }
        for (i = plan.dims.length - 1; i >= 0; i--) {
            var d = plan.dims[i]; if (distToSeg(p, { x: d.x1, y: d.y1 }, { x: d.x2, y: d.y2 }) <= tol) return { type: 'dim', id: d.id };
        }
        for (i = plan.sketches.length - 1; i >= 0; i--) {
            var sk = plan.sketches[i]; if (sk.pts.some(function (q, n) { return n && distToSeg(p, sk.pts[n - 1], q) <= sk.w / 2 + tol; })) return { type: 'sketch', id: sk.id };
        }
        for (i = plan.openings.length - 1; i >= 0; i--) {
            var o = plan.openings[i], w = getWall(o.wall); if (!w) continue;
            var t = projT(p, wallA(w), wallB(w)), L = wallLen(w);
            if (distToSeg(p, wallA(w), wallB(w)) <= w.t / 2 + tol && Math.abs((t - o.t) * L) <= o.w / 2) return { type: 'opening', id: o.id };
        }
        var nw = nearestWall(p, tol); if (nw) return { type: 'wall', id: nw.wall.id };
        for (i = plan.rooms.length - 1; i >= 0; i--) if (pointInPoly(p, plan.rooms[i].pts)) return { type: 'room', id: plan.rooms[i].id };
        return null;
    }

    // ------------------------------------------------------------------ creation
    function addWall(a, b) {
        if (dist(a, b) < 1) return null;
        var w = { id: uid('w'), x1: a.x, y1: a.y, x2: b.x, y2: b.y, t: settings.wallThickness };
        plan.walls.push(w); return w;
    }
    function nextRoomName() { return 'Room ' + (plan.rooms.length + 1); }
    function newRoom(pts) {
        var room = { id: uid('r'), pts: pts.map(function (p) { return { x: p.x, y: p.y }; }), name: nextRoomName(), color: COLORS[plan.rooms.length % COLORS.length] };
        if (plan.floorPic) room.pic = plan.floorPic;
        plan.rooms.push(room); return room;
    }
    // Spaces enclosed by walls (Android: WallLoops.kt): rings in which every wall end meets exactly
    // one other. Walls that branch off or cross are left alone: it isn't clear which space they bound.
    function closedLoops() {
        var corners = [], at = [], seen = {}, out = [];
        var cornerOf = function (p) { var i = corners.findIndex(function (c) { return dist(c, p) <= 2; }); if (i < 0) { i = corners.push(p) - 1; at.push([]); } return i; };
        var ends = plan.walls.map(function (w, i) { var e = [cornerOf(wallA(w)), cornerOf(wallB(w))]; at[e[0]].push(i); if (e[1] !== e[0]) at[e[1]].push(i); return e; });
        plan.walls.forEach(function (w, first) {
            if (seen[first] || ends[first][0] === ends[first][1]) return;
            var ring = [first], pts = [ends[first][0]], c = ends[first][1];
            while (c !== pts[0]) {
                if (at[c].length !== 2) return;
                var next = at[c][0] === ring[ring.length - 1] ? at[c][1] : at[c][0];
                if (ends[next][0] === ends[next][1]) return;
                pts.push(c); ring.push(next); c = ends[next][0] === c ? ends[next][1] : ends[next][0];
            }
            if (ring.length < 3 || at[pts[0]].length !== 2) return;
            ring.forEach(function (i) { seen[i] = 1; });
            out.push({ walls: ring.map(function (i) { return plan.walls[i].id; }), pts: pts.map(function (i) { return corners[i]; }) });
        });
        // Not those that are a room already, or that go around one.
        return out.filter(function (l) {
            return polyArea(l.pts) >= 100 && !plan.rooms.some(function (r) {
                var mid = { x: 0, y: 0 }; r.pts.forEach(function (p) { mid.x += p.x / r.pts.length; mid.y += p.y / r.pts.length; });
                return pointInPoly(mid, l.pts) || l.pts.every(function (p) { return r.pts.some(function (q) { return dist(p, q) <= 2; }); });
            });
        });
    }
    function finishWallDraft(closeLoop) {
        if (!draft || draft.kind !== 'wall') return;
        if (closeLoop && draft.pts.length >= 3) {
            newRoom(draft.pts);
        }
        draft = null; changed();
    }
    function deleteSelection() {
        if (!sel) return;
        if (sel.type === 'all') {
            record(); var left = 0;
            ALL.forEach(function (k) { plan[k] = plan[k].filter(function (x) { return x.locked && ++left; }); });
            plan.openings = plan.openings.filter(function (o) { return getWall(o.wall); });
            sel = null; showProps(); changed(); if (left) flashHint('Locked items were kept.'); return;
        }
        if (isLocked(find(sel.type, sel.id))) return;
        record();
        if (sel.type === 'wall') { plan.walls = plan.walls.filter(function (w) { return w.id !== sel.id; }); plan.openings = plan.openings.filter(function (o) { return o.wall !== sel.id; }); }
        else {
            var key = { room: 'rooms', opening: 'openings', item: 'items', label: 'labels', dim: 'dims', sketch: 'sketches' }[sel.type];
            plan[key] = plan[key].filter(function (x) { return x.id !== sel.id; });
        }
        sel = null; showProps(); changed();
    }

    // ------------------------------------------------------------------ wall shapes (Android: WallShape.kt)
    var ALL = ['walls', 'rooms', 'openings', 'items', 'labels', 'dims', 'sketches'];
    var wallShape = 'continuous', THIN = 5, ARM = .36;
    /** Corners of a shape dragged from a to b, and whether its last corner joins the first. */
    function shapePoints(shape, a, b) {
        var x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, ax = (x1 - x0) * ARM, ay = (y1 - y0) * ARM, pts;
        if (shape === 'thin') pts = [[a.x, a.y], [b.x, b.y]];
        else if (shape === 'curve') {
            var L = dist(a, b) || 1, nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L; pts = [];
            for (var i = 0; i <= 10; i++) { var t = i / 10, h = L * .28 * Math.sin(t * Math.PI); pts.push([a.x + (b.x - a.x) * t + nx * h, a.y + (b.y - a.y) * t + ny * h]); }
        }
        else if (shape === 'l') pts = [[x0, y0], [x0 + ax, y0], [x0 + ax, y1 - ay], [x1, y1 - ay], [x1, y1], [x0, y1]];
        else if (shape === 't') pts = [[x0, y0], [x1, y0], [x1, y0 + ay], [mx + ax / 2, y0 + ay], [mx + ax / 2, y1], [mx - ax / 2, y1], [mx - ax / 2, y0 + ay], [x0, y0 + ay]];
        else if (shape === 'u') pts = [[x0, y0], [x0 + ax, y0], [x0 + ax, y1 - ay], [x1 - ax, y1 - ay], [x1 - ax, y0], [x1, y0], [x1, y1], [x0, y1]];
        else if (shape === 'h') pts = [[x0, y0], [x0 + ax, y0], [x0 + ax, my - ay / 2], [x1 - ax, my - ay / 2], [x1 - ax, y0], [x1, y0], [x1, y1], [x1 - ax, y1], [x1 - ax, my + ay / 2], [x0 + ax, my + ay / 2], [x0 + ax, y1], [x0, y1]];
        else pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
        return { pts: pts.map(function (p) { return { x: p[0], y: p[1] }; }), closed: shape !== 'thin' && shape !== 'curve' };
    }
    function addShape(shape, a, b) {
        if (shape === 'thin' || shape === 'curve' ? dist(a, b) < 20 : Math.abs(b.x - a.x) < 20 || Math.abs(b.y - a.y) < 20) return;
        record();
        var s = shapePoints(shape, a, b);
        s.pts.forEach(function (p, i) { var q = s.pts[i + 1] || (s.closed && s.pts[0]), w = q && addWall(p, q); if (w && shape === 'thin') w.t = THIN; });
        if (s.closed) { sel = { type: 'room', id: newRoom(s.pts).id }; showProps(); }
    }
    function showShapes() {
        var bar = document.getElementById('wall-shapes'); bar.hidden = tool !== 'wall';
        bar.querySelectorAll('[data-shape]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-shape') === wallShape)); });
    }
    document.getElementById('wall-shapes').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-shape]'); if (!b) return;
        if (draft) finishWallDraft(false);
        wallShape = b.getAttribute('data-shape'); draft = null; showShapes(); render();
        flashHint(wallShape === 'continuous' ? HINTS.wall : b.getAttribute('aria-label') + ': drag on the plan, or ' + (TOUCHING ? 'tap' : 'click') + ' where it starts and where it ends.');
    });
    /** A bend point: one wall becomes two that meet in the middle of its longest free stretch. */
    function splitWall(w) {
        var L = wallLen(w), taken = plan.openings.filter(function (o) { return o.wall === w.id; }).map(function (o) { return [o.t - o.w / 2 / L, o.t + o.w / 2 / L]; }).sort(function (a, b) { return a[0] - b[0]; });
        var best = null, from = 0; taken.concat([[1, 1]]).forEach(function (r) { if (!best || r[0] - from > best[1] - best[0]) best = [from, r[0]]; from = Math.max(from, r[1]); });
        if ((best[1] - best[0]) * L < 20) { flashHint('There is no free place on this wall for a bend point.'); return; }
        record();
        var t = (best[0] + best[1]) / 2, m = { x: w.x1 + (w.x2 - w.x1) * t, y: w.y1 + (w.y2 - w.y1) * t }, n = Object.assign({}, w, { id: uid('w'), x1: m.x, y1: m.y });
        plan.openings.forEach(function (o) { if (o.wall !== w.id) return; if (o.t > t) { o.wall = n.id; o.t = (o.t - t) / (1 - t); } else o.t = o.t / t; });
        w.x2 = m.x; w.y2 = m.y; plan.walls.push(n);
        plan.rooms.forEach(function (r) {
            for (var i = 0; i < r.pts.length; i++) {
                var a = r.pts[i], b = r.pts[(i + 1) % r.pts.length];
                if (distToSeg(m, a, b) < 1 && dist(m, a) > 1 && dist(m, b) > 1) { r.pts.splice(i + 1, 0, { x: m.x, y: m.y }); break; }
            }
        });
        changed(); flashHint('Bend point added. Drag it to shape the wall.');
    }
    function box(r) {
        var xs = r.pts.map(function (p) { return p.x; }), ys = r.pts.map(function (p) { return p.y; });
        return { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys), w: Math.max.apply(null, xs) - Math.min.apply(null, xs), h: Math.max.apply(null, ys) - Math.min.apply(null, ys) };
    }
    /** Room size by number: stretched from its top left corner; joined walls follow. */
    function resizeRoom(r, w, h) {
        var b = box(r); if (!(b.w > 0 && b.h > 0)) return;
        var moves = r.pts.map(function (p) { return { refs: jointAt(p), to: { x: b.x + (p.x - b.x) * w / b.w, y: b.y + (p.y - b.y) * h / b.h } }; });
        moves.forEach(function (m) { moveJoint(m.refs, m.to); });
    }
    function isLocked(o) { if (!o || !o.locked) return false; flashHint('This item is locked. Unlock it to make changes.'); return true; }
    function selectAll() {
        if (isEmpty()) { flashHint('Nothing drawn to select yet.'); return; }
        var on = !(sel && sel.type === 'all'); setTool('select'); sel = on ? { type: 'all' } : null; showProps(); render();
        if (on) flashHint('Everything is selected. Drag to move it all; Esc to stop.');
    }

    // ------------------------------------------------------------------ moving
    // The wall ends / room corners sitting on p, captured once when a drag starts so the
    // joint never picks up other corners it passes over.
    function jointAt(p) {
        var refs = [], near = function (x, y) { return Math.abs(x - p.x) < .5 && Math.abs(y - p.y) < .5; };
        plan.walls.forEach(function (w) {
            if (near(w.x1, w.y1)) refs.push({ o: w, kx: 'x1', ky: 'y1', wall: w.id });
            if (near(w.x2, w.y2)) refs.push({ o: w, kx: 'x2', ky: 'y2', wall: w.id });
        });
        plan.rooms.forEach(function (r) { r.pts.forEach(function (q) { if (near(q.x, q.y)) refs.push({ o: q, kx: 'x', ky: 'y' }); }); });
        return refs;
    }
    function moveJoint(refs, np) { refs.forEach(function (r) { r.o[r.kx] = np.x; r.o[r.ky] = np.y; }); }
    function moveEndpoint(oldP, newP) {
        // Move every wall end / room corner sitting on oldP so joints stay connected.
        plan.walls.forEach(function (w) {
            if (Math.abs(w.x1 - oldP.x) < .5 && Math.abs(w.y1 - oldP.y) < .5) { w.x1 = newP.x; w.y1 = newP.y; }
            if (Math.abs(w.x2 - oldP.x) < .5 && Math.abs(w.y2 - oldP.y) < .5) { w.x2 = newP.x; w.y2 = newP.y; }
        });
        plan.rooms.forEach(function (r) { r.pts.forEach(function (q) { if (Math.abs(q.x - oldP.x) < .5 && Math.abs(q.y - oldP.y) < .5) { q.x = newP.x; q.y = newP.y; } }); });
    }
    function startDrag(p, hit) {
        var obj = find(hit.type, hit.id); if (!obj || obj.locked) return;
        var redoBefore = redoStack;
        record();
        if (hit.type === 'wall') {
            var w = obj, endTol = 12 / view.s, end = dist(p, wallA(w)) < endTol ? wallA(w) : dist(p, wallB(w)) < endTol ? wallB(w) : null;
            if (end) {
                var joint = jointAt(end);
                drag = { kind: 'endpoint', joint: joint, walls: joint.filter(function (r) { return r.wall; }).map(function (r) { return r.wall; }), redo: redoBefore, moved: false };
                return;
            }
            var ja = jointAt(wallA(w)), jb = jointAt(wallB(w));
            // A zero-length wall has both ends in one joint: move each reference only once.
            jb = jb.filter(function (r) { return ja.indexOf(r) < 0 && !ja.some(function (q) { return q.o === r.o && q.kx === r.kx; }); });
            drag = { kind: 'wall', start: p, a: wallA(w), b: wallB(w), wall: w.id, jointA: ja, jointB: jb };
        } else if (hit.type === 'room') {
            drag = { kind: 'room', start: p, orig: obj.pts.map(function (q) { return { x: q.x, y: q.y }; }), room: obj.id };
        } else if (hit.type === 'opening') {
            drag = { kind: 'opening', id: obj.id };
        } else if (hit.type === 'sketch') {
            drag = { kind: 'sketch', start: p, orig: obj.pts.map(function (q) { return { x: q.x, y: q.y }; }), id: obj.id };
        } else if (hit.type === 'dim') {
            drag = { kind: 'dim', start: p, orig: { x1: obj.x1, y1: obj.y1, x2: obj.x2, y2: obj.y2 }, id: obj.id };
        } else {
            drag = { kind: 'point', start: p, orig: { x: obj.x, y: obj.y }, type: hit.type, id: obj.id };
        }
        drag.moved = false; drag.redo = redoBefore;
    }
    function doDrag(p, ev) {
        if (!drag) return;
        drag.moved = true;
        var g = function (v) { return settings.snap ? Math.round(v / 10) * 10 : v; };
        if (drag.kind === 'endpoint') {
            moveJoint(drag.joint, snap(p, drag.walls));
        } else if (drag.kind === 'wall') {
            var dx = g(p.x - drag.start.x), dy = g(p.y - drag.start.y);
            var na = { x: drag.a.x + dx, y: drag.a.y + dy }, nb = { x: drag.b.x + dx, y: drag.b.y + dy };
            moveJoint(drag.jointA, na); moveJoint(drag.jointB, nb);
        } else if (drag.kind === 'room') {
            var r = find('room', drag.room), ddx = g(p.x - drag.start.x), ddy = g(p.y - drag.start.y);
            r.pts.forEach(function (q, i) { q.x = drag.orig[i].x + ddx; q.y = drag.orig[i].y + ddy; });
        } else if (drag.kind === 'sketch') {
            var sk = find('sketch', drag.id); sk.pts.forEach(function (q, i) { q.x = drag.orig[i].x + p.x - drag.start.x; q.y = drag.orig[i].y + p.y - drag.start.y; });
        } else if (drag.kind === 'all') {
            var was = JSON.parse(drag.orig), ox = g(p.x - drag.start.x), oy = g(p.y - drag.start.y), mv = function (q) { q.x += ox; q.y += oy; };
            ['walls', 'dims'].forEach(function (k) { was[k].forEach(function (w) { if (!w.locked) { w.x1 += ox; w.x2 += ox; w.y1 += oy; w.y2 += oy; } }); });
            ['rooms', 'sketches'].forEach(function (k) { was[k].forEach(function (r) { if (!r.locked) r.pts.forEach(mv); }); });
            ['items', 'labels'].forEach(function (k) { was[k].forEach(function (q) { if (!q.locked) mv(q); }); });
            ALL.forEach(function (k) { plan[k] = was[k]; });
        } else if (drag.kind === 'opening') {
            var o = find('opening', drag.id), w = getWall(o.wall);
            if (w) { var L = wallLen(w), half = o.w / 2 / L; o.t = Math.max(half, Math.min(1 - half, projT(p, wallA(w), wallB(w)))); }
        } else if (drag.kind === 'dim') {
            var d = find('dim', drag.id), mx = g(p.x - drag.start.x), my = g(p.y - drag.start.y);
            d.x1 = drag.orig.x1 + mx; d.y1 = drag.orig.y1 + my; d.x2 = drag.orig.x2 + mx; d.y2 = drag.orig.y2 + my;
        } else if (drag.kind === 'point') {
            var obj = find(drag.type, drag.id);
            obj.x = drag.orig.x + g(p.x - drag.start.x); obj.y = drag.orig.y + g(p.y - drag.start.y);
        }
        render();
    }
    function endDrag() {
        if (!drag) return;
        if (!drag.moved) { undoStack.pop(); redoStack = drag.redo || redoStack; } else changed();
        drag = null; updateButtons(); showProps();
    }

    // ------------------------------------------------------------------ pointer input
    function evPoint(ev) { var r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
    var lastClick = 0;
    var pressAt = null;                                            // where the button or finger went down while drawing walls
    function pulled(ev) { var q = evPoint(ev); return !!pressAt && dist(pressAt, q) > (ev.pointerType === 'touch' ? 14 : 8); }
    function shapeEnd(wp, ev) { return wallShape === 'thin' || wallShape === 'curve' ? constrain(draft.a, snap(wp), ev) : snap(wp); }
    /** The next corner of a wall. */
    function wallPoint(wp, dbl, ev) {
        var p = snap(wp);
        if (draft && draft.pts.length) p = constrain(draft.pts[draft.pts.length - 1], p, ev);
        if (!draft) { draft = { kind: 'wall', pts: [p] }; render(); return; }
        var first = draft.pts[0], last = draft.pts[draft.pts.length - 1];
        if (dbl && dist(p, last) < 1) { finishWallDraft(false); return; }
        if (dist(p, last) < 1) return;
        record(); var added = addWall(last, p);
        if (draft.pts.length >= 2 && dist(p, first) < 1) { finishWallDraft(true); return; }
        // It may have closed a ring with walls drawn earlier.
        var ring = added && closedLoops().filter(function (l) { return l.walls.indexOf(added.id) >= 0; })[0];
        if (ring) { newRoom(ring.pts); finishWallDraft(false); return; }
        draft.pts.push(p); changed();
    }
    canvas.addEventListener('pointerdown', function (ev) {
        canvas.focus();
        canvas.setPointerCapture(ev.pointerId);
        pointers.set(ev.pointerId, evPoint(ev));
        if (pointers.size === 2) { // start pinch
            pressAt = null;
            var pts = Array.from(pointers.values());
            pinch = { d: dist(pts[0], pts[1]), mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }, s: view.s, vx: view.x, vy: view.y };
            draft = draft && draft.kind === 'wall' ? draft : null; if (drag && drag.kind !== 'pan') { if (drag.moved) restore(undoStack.pop()); else undoStack.pop(); redoStack = drag.redo || redoStack; } drag = null; render(); return;
        }
        var sp = evPoint(ev), wp = toWorld(sp.x, sp.y);
        var panning = tool === 'pan' || ev.button === 1 || ev.button === 2 || spaceDown;
        if (panning) { drag = { kind: 'pan', sx: sp.x, sy: sp.y, vx: view.x, vy: view.y }; canvas.classList.add('panning'); return; }
        if (ev.button !== 0) return;
        var now = Date.now(), dbl = now - lastClick < 320; lastClick = now;

        if (tool === 'select') {
            var hit = hitTest(wp);
            if (hit && sel && sel.type === 'all') { var rb = redoStack; record(); drag = { kind: 'all', start: wp, orig: JSON.stringify(plan), moved: false, redo: rb }; return; }
            sel = hit; showProps();
            if (dbl && hit && hit.type === 'label') { pointers.delete(ev.pointerId); editLabel(find('label', hit.id)); render(); return; }
            if (hit) startDrag(wp, hit);
            else drag = { kind: 'pan', sx: sp.x, sy: sp.y, vx: view.x, vy: view.y };
            render(); return;
        }
        if (tool === 'draw') { draft = { kind: 'free', pts: [wp] }; return; }
        if (tool === 'wall' && wallShape !== 'continuous') {       // drag, or click one corner and then the other
            pressAt = { x: sp.x, y: sp.y };
            if (draft && draft.kind === 'shape') draft.b = shapeEnd(wp, ev);
            else { var s0 = snap(wp); draft = { kind: 'shape', a: s0, b: s0 }; }
            render(); return;
        }
        if (tool === 'wall') { pressAt = { x: sp.x, y: sp.y, first: !draft }; wallPoint(wp, dbl, ev); return; }
        if (tool === 'room' || tool === 'dim') { var a = snap(wp); draft = { kind: tool, a: a, b: a }; return; }
        if (tool === 'door' || tool === 'window') {
            var nw = nearestWall(wp, 30 / view.s);
            if (!nw) { flashHint('Click on a wall to add a ' + tool + '.'); return; }
            var L = wallLen(nw.wall), ow = Math.min(tool === 'door' ? 90 : 120, L - 10);
            if (ow < 20) { flashHint('That wall is too short.'); return; }
            record();
            var half = ow / 2 / L, o = { id: uid('o'), kind: tool, wall: nw.wall.id, t: Math.max(half, Math.min(1 - half, nw.t)), w: ow, flip: false, hinge: false };
            plan.openings.push(o); sel = { type: 'opening', id: o.id }; showProps(); changed(); return;
        }
        if (tool === 'furniture') {
            if (!pendingSymbol) { openLibrary(); return; }
            record();
            var ps = snap(wp), it = { id: uid('i'), cat: pendingSymbol.cat, file: pendingSymbol.file, label: pendingSymbol.label, x: ps.x, y: ps.y, w: pendingSymbol.w, h: pendingSymbol.h, rot: 0 };
            plan.items.push(it); sel = { type: 'item', id: it.id };
            setTool('select'); showProps(); changed(); return;
        }
        if (tool === 'label') {
            var at = wp;
            askLabel(null).then(function (st) {
                if (!st) { setTool('select'); return; }
                record(); var lp = snap(at), nl = Object.assign({ id: uid('l'), x: lp.x, y: lp.y }, st);
                plan.labels.push(nl); sel = { type: 'label', id: nl.id }; setTool('select'); showProps(); changed();
            });
            return;
        }
    });
    canvas.addEventListener('pointermove', function (ev) {
        if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, evPoint(ev));
        if (pinch && pointers.size === 2) {
            var pts = Array.from(pointers.values()), d = dist(pts[0], pts[1]), mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
            var ns = clampScale(pinch.s * d / pinch.d), wx = (pinch.mid.x - pinch.vx) / pinch.s, wy = (pinch.mid.y - pinch.vy) / pinch.s;
            view.s = ns; view.x = mid.x - wx * ns; view.y = mid.y - wy * ns; render(); return;
        }
        var sp = evPoint(ev), wp = toWorld(sp.x, sp.y);
        hoverRaw = wp; hoverPt = snap(wp);
        if (draft && draft.kind === 'wall' && draft.pts.length) hoverPt = constrain(draft.pts[draft.pts.length - 1], hoverPt, ev);
        setStatus(wp);
        if (drag && drag.kind === 'pan') { view.x = drag.vx + sp.x - drag.sx; view.y = drag.vy + sp.y - drag.sy; render(); return; }
        if (drag) { doDrag(wp, ev); return; }
        if (draft && draft.kind === 'free') { if (dist(draft.pts[draft.pts.length - 1], wp) * view.s >= 3) draft.pts.push(wp); render(); return; }
        if (draft && draft.kind === 'shape') draft.b = shapeEnd(wp, ev);
        if (draft && (draft.kind === 'room' || draft.kind === 'dim')) { draft.b = draft.kind === 'dim' ? constrain(draft.a, snap(wp), ev) : snap(wp); }
        if (tool !== 'select' || draft) render();
    });
    function pointerEnd(ev) {
        pointers.delete(ev.pointerId);
        if (draft && (draft.kind === 'room' || draft.kind === 'dim') && ev.type === 'pointerup') {
            var up = evPoint(ev), wp = toWorld(up.x, up.y);
            draft.b = draft.kind === 'dim' ? constrain(draft.a, snap(wp), ev) : snap(wp);
        }
        if (pointers.size < 2) pinch = null;
        canvas.classList.remove('panning');
        if (drag && drag.kind === 'pan') { drag = null; return; }
        if (drag) { endDrag(); return; }
        if (draft && draft.kind === 'shape') {
            if (ev.type !== 'pointerup') { draft = null; pressAt = null; render(); return; }
            var up1 = evPoint(ev), n = plan.walls.length, sh = draft; draft.b = shapeEnd(toWorld(up1.x, up1.y), ev);
            if (sh.b) addShape(wallShape, sh.a, sh.b);
            if (plan.walls.length > n) { draft = null; changed(); }
            else { flashHint((TOUCHING ? 'Now tap' : 'Now click') + ' where it should end.'); render(); }
            pressAt = null; return;
        }
        if (draft && draft.kind === 'wall') {
            // Pulled from one point to another: that is a whole wall by itself.
            if (ev.type === 'pointerup' && pulled(ev)) { var one = pressAt.first, up2 = evPoint(ev); wallPoint(toWorld(up2.x, up2.y), false, ev); if (one && draft) finishWallDraft(false); }
            pressAt = null; return;
        }
        if (draft && draft.kind === 'free') {
            var line = draft.pts; draft = null;
            if (ev.type === 'pointerup' && line.length >= 2) { record(); plan.sketches.push({ id: uid('s'), pts: line.map(function (q) { return { x: Math.round(q.x * 10) / 10, y: Math.round(q.y * 10) / 10 }; }), color: sketchStyle.color, w: sketchStyle.w }); }
            changed(); return;
        }
        if (draft && draft.kind === 'room' && draft.b) {
            var a = draft.a, b = draft.b;
            if (Math.abs(b.x - a.x) >= 20 && Math.abs(b.y - a.y) >= 20) {
                record();
                var pts = [{ x: a.x, y: a.y }, { x: b.x, y: a.y }, { x: b.x, y: b.y }, { x: a.x, y: b.y }];
                for (var i = 0; i < 4; i++) addWall(pts[i], pts[(i + 1) % 4]);
                var r = { id: uid('r'), pts: pts, name: nextRoomName(), color: COLORS[plan.rooms.length % COLORS.length] };
                if (plan.floorPic) r.pic = plan.floorPic;
                plan.rooms.push(r); sel = { type: 'room', id: r.id }; showProps();
            } else if (ev.type === 'pointerup' && dist(a, b) < 20) {
                // A click: fill the smallest closed ring of walls around it.
                var here = closedLoops().filter(function (l) { return pointInPoly(wp, l.pts); }).sort(function (x, y) { return polyArea(x.pts) - polyArea(y.pts); })[0];
                if (here) { record(); sel = { type: 'room', id: newRoom(here.pts).id }; showProps(); }
            }
            draft = null; changed(); return;
        }
        if (draft && draft.kind === 'dim' && draft.b) {
            if (dist(draft.a, draft.b) >= 5) { record(); var d = { id: uid('d'), x1: draft.a.x, y1: draft.a.y, x2: draft.b.x, y2: draft.b.y }; plan.dims.push(d); sel = { type: 'dim', id: d.id }; showProps(); }
            draft = null; changed();
        }
    }
    canvas.addEventListener('pointerup', pointerEnd);
    canvas.addEventListener('pointercancel', pointerEnd);
    canvas.addEventListener('pointerleave', function () { if (!drag) { hoverPt = null; hoverRaw = null; render(); } });
    canvas.addEventListener('dblclick', function (ev) { if (tool === 'wall' && draft) { ev.preventDefault(); finishWallDraft(false); } });
    canvas.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    canvas.addEventListener('wheel', function (ev) {
        ev.preventDefault();
        var sp = evPoint(ev);
        if (ev.ctrlKey || ev.metaKey || Math.abs(ev.deltaY) >= Math.abs(ev.deltaX)) {
            zoomAt(sp, Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0015)));
        } else { view.x -= ev.deltaX; view.y -= ev.deltaY; render(); }
    }, { passive: false });

    function clampScale(s) { return Math.max(0.03, Math.min(6, s)); }
    function zoomAt(sp, factor) {
        var ns = clampScale(view.s * factor), w = toWorld(sp.x, sp.y);
        view.s = ns; view.x = sp.x - w.x * ns; view.y = sp.y - w.y * ns; render();
    }
    function bounds() {
        var xs = [], ys = [];
        plan.walls.forEach(function (w) { xs.push(w.x1, w.x2); ys.push(w.y1, w.y2); });
        plan.rooms.forEach(function (r) { r.pts.forEach(function (p) { xs.push(p.x); ys.push(p.y); }); });
        plan.items.forEach(function (i) { var m = Math.max(i.w, i.h) / 2; xs.push(i.x - m, i.x + m); ys.push(i.y - m, i.y + m); });
        plan.labels.forEach(function (l) { xs.push(l.x - 60, l.x + 60); ys.push(l.y - 20, l.y + 20); });
        plan.dims.forEach(function (d) { xs.push(d.x1, d.x2); ys.push(d.y1, d.y2); });
        plan.sketches.forEach(function (s) { s.pts.forEach(function (p) { xs.push(p.x); ys.push(p.y); }); });
        if (!xs.length) return null;
        return { x0: Math.min.apply(null, xs), y0: Math.min.apply(null, ys), x1: Math.max.apply(null, xs), y1: Math.max.apply(null, ys) };
    }
    function fit() {
        var b = bounds();
        if (!b) { view.s = 0.5; view.x = W / 2; view.y = H / 2; render(); return; }
        var pad = 80, bw = Math.max(100, b.x1 - b.x0), bh = Math.max(100, b.y1 - b.y0);
        view.s = clampScale(Math.min((W - pad * 2) / bw, (H - pad * 2) / bh));
        view.x = W / 2 - (b.x0 + bw / 2) * view.s; view.y = H / 2 - (b.y0 + bh / 2) * view.s;
        render();
    }

    // ------------------------------------------------------------------ keyboard
    var keyTools = { v: 'select', w: 'wall', r: 'room', d: 'door', n: 'window', f: 'furniture', t: 'label', m: 'dim', h: 'pan', p: 'draw' };
    document.addEventListener('keydown', function (ev) {
        var typing = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
        var mod = ev.ctrlKey || ev.metaKey;
        if (mod && ev.key.toLowerCase() === 's') { ev.preventDefault(); saveNow(); return; }
        if (typing) return;
        if (mod && ev.key.toLowerCase() === 'a') { ev.preventDefault(); if (!sel || sel.type !== 'all') selectAll(); return; }
        if (mod && ev.key.toLowerCase() === 'z') { ev.preventDefault(); if (ev.shiftKey) redo(); else undo(); return; }
        if (mod && ev.key.toLowerCase() === 'y') { ev.preventDefault(); redo(); return; }
        if (ev.key === ' ') { spaceDown = true; canvas.classList.add('panning'); ev.preventDefault(); return; }
        if (ev.key === 'Escape') { if (draft) { draft = null; render(); } else { sel = null; showProps(); render(); } return; }
        if (ev.key === 'Enter' && draft && draft.kind === 'wall') { finishWallDraft(false); return; }
        if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel) { ev.preventDefault(); deleteSelection(); return; }
        if ((ev.key === '[' || ev.key === ']') && sel && sel.type === 'item') { var it = find('item', sel.id); if (isLocked(it)) return; record(); it.rot = ((it.rot || 0) + (ev.key === ']' ? 90 : -90) + 360) % 360; showProps(); changed(); return; }
        if (ev.key === '?') { openHelp(); return; }
        if (!mod && keyTools[ev.key.toLowerCase()]) setTool(keyTools[ev.key.toLowerCase()]);
        if (ev.key === '+' || ev.key === '=') zoomAt({ x: W / 2, y: H / 2 }, 1.2);
        if (ev.key === '-') zoomAt({ x: W / 2, y: H / 2 }, 1 / 1.2);
    });
    document.addEventListener('keyup', function (ev) { if (ev.key === ' ') { spaceDown = false; canvas.classList.remove('panning'); } });

    // ------------------------------------------------------------------ label dialog (Android: LabelPrompt.kt)
    var LABEL_COLORS = ['#37474f', '#616161', '#e53935', '#fb8c00', '#43a047', '#1e88e5', '#8e24aa', '#6d4c41'];
    var LABEL_SIZES = [['S', 25, 11], ['M', 40, 13], ['L', 60, 15], ['XL', 85, 16], ['B', 120, 19]];
    var labelStyle = { size: 40, color: '#37474f', bg: null, underline: 0 };   // the last style used
    function askLabel(old) {
        var st = Object.assign({}, labelStyle, old ? { size: old.size, color: old.color || '#37474f', bg: old.bg || null, underline: old.underline || 0 } : {}), text = old ? old.text : '';
        var pick = function (name, list) { return '<div class="lbl-row' + (name === 'color' ? ' lbl-colors' : '') + '" data-pick="' + name + '">' + list.map(function (o) { return '<button type="button" data-v="' + o[1] + '" style="' + (o[2] || '') + '"' + (o[3] ? ' aria-label="' + o[3] + '"' : '') + '>' + o[0] + '</button>'; }).join('') + '</div>'; };
        var names = ['Slate', 'Grey', 'Red', 'Orange', 'Green', 'Blue', 'Purple', 'Brown'];
        return FPUI.show({
            title: old ? 'Edit label' : 'Add Label', icon: 'text', wide: true, head: '<div class="lbl-preview" aria-hidden="true"><span></span></div>',
            body: '<label class="bd-field">Label Text<input name="text" maxlength="80" placeholder="Enter label text" autocomplete="off"></label>' +
                '<div class="lbl-sec">Text Size</div>' + pick('size', LABEL_SIZES.map(function (z) { return [z[0], z[1], 'font-size:' + z[2] + 'px']; })) +
                '<div class="lbl-sec">Text Color</div>' + pick('color', LABEL_COLORS.map(function (c, i) { return ['', c, '--c:' + c, names[i]]; })) +
                '<div class="lbl-sec">Background</div>' + pick('bg', [['Solid', '#ffffff'], ['Transparent', '']]) +
                '<div class="lbl-sec">Underline</div>' + pick('underline', [['None', 0], ['Single', 1], ['Double', 2]]),
            buttons: [{ id: 'cancel', text: 'Cancel' }, { id: 'ok', text: old ? 'Save' : 'Add Label', kind: 'main', submit: true }],
            setup: function (d) {
                var input = d.querySelector('input'), show = d.querySelector('.lbl-preview span'), ok = d.querySelector('[data-answer=ok]');
                var draw = function () {
                    show.textContent = text.trim() || 'Label'; show.style.color = st.color; show.style.background = st.bg || 'transparent'; show.style.opacity = text.trim() ? 1 : .45;
                    show.style.fontSize = Math.max(13, Math.min(40, 10 + st.size * .32)) + 'px';
                    show.style.textDecoration = st.underline ? 'underline ' + (st.underline === 2 ? 'double' : 'solid') : 'none';
                    d.querySelectorAll('[data-pick]').forEach(function (g) {
                        var v = String(st[g.getAttribute('data-pick')] || (g.getAttribute('data-pick') === 'underline' ? 0 : ''));
                        g.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v').toLowerCase() === v.toLowerCase())); });
                    });
                    ok.disabled = !text.trim();
                };
                input.value = text; input.addEventListener('input', function () { text = input.value; draw(); });
                d.addEventListener('click', function (e) {
                    var b = e.target.closest('[data-v]'); if (!b) return;
                    var k = b.parentNode.getAttribute('data-pick'), v = b.getAttribute('data-v');
                    st[k] = k === 'size' || k === 'underline' ? +v : v || null; draw();
                });
                draw(); input.focus();
            }
        }).then(function (a) {
            if (a !== 'ok' || !text.trim()) return null;
            labelStyle = Object.assign({}, st);
            return Object.assign({ text: text.trim().slice(0, 80) }, st);
        });
    }
    function editLabel(l) { askLabel(l).then(function (st) { if (!st) return; l = find('label', l.id); if (!l) return; record(); Object.assign(l, st); showProps(); changed(); }); }

    // ------------------------------------------------------------------ save, clear and leave dialogs (Android: EditorDialogs.kt)
    // Save finishes the drawing: name it once, save it, then show it in Saved Plans. Ctrl+S saves and stays.
    function finishAndSave() {
        var nameEl = document.getElementById('plan-name'), name = nameEl.value.trim();
        var go = function () {
            FPAuth.require(function () { if (saveNow()) { leavingWithDraft = true; location.href = FP.url('/app/plans'); } }, 'Sign in to save this plan to your account. Your drawing stays here while you sign in.');
        };
        if (savedOnce && name && name !== 'Untitled plan') { go(); return; }
        var use = function (n) { nameEl.value = n; readName(); if (!FPAuth.user()) keepDraft(); };
        // Exporting needs no account, so signed out the drawing stays a draft and is exported from here.
        var also = {
            title: FPAuth.user() ? 'Save and export' : 'Export without signing in', text: 'PDF, PNG, JPEG, SVG, 2D + 3D DXF',
            run: function (n) { use(n); if (!FPAuth.user() || saveNow() !== false) openExport(); }
        };
        FPUI.askName({ title: 'Save plan', icon: 'save', value: name || 'Untitled plan', also: also }).then(function (n) { if (n) { use(n); go(); } });
    }
    function clearCanvas() {
        if (isEmpty()) { flashHint('The canvas is already empty.'); return; }
        FPUI.show({ title: 'Clear everything?', icon: 'trash', message: 'This removes everything drawn on the canvas. You can undo it.', buttons: [{ id: 'cancel', text: 'Cancel' }, { id: 'ok', text: 'Clear', kind: 'red' }] }).then(function (a) {
            if (a !== 'ok') return;
            record(); ['walls', 'rooms', 'openings', 'items', 'labels', 'dims', 'sketches'].forEach(function (k) { plan[k] = []; }); delete plan.floorPic;
            sel = null; draft = null; showProps(); changed();
        });
    }
    // Leaving with a drawing that is only in this tab (signed out). Signed in, everything is saved already.
    root.querySelectorAll('.ed-back, .ed-brand').forEach(function (link) {
        link.addEventListener('click', function (ev) {
            if (ev.ctrlKey || ev.metaKey || ev.shiftKey || FPAuth.user() || isEmpty() || savedOnce) return;
            ev.preventDefault(); readName();
            FPUI.show({ title: 'Save changes?', message: 'Your plan has unsaved changes.', stake: plan, planName: plan.name, keep: 'Keep editing',
                buttons: [{ id: 'discard', text: 'Discard', kind: 'soft-red' }, { id: 'save', text: 'Save', kind: 'main' }] }).then(function (a) {
                if (a === 'save') finishAndSave();
                if (a === 'discard') { try { sessionStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ } leavingWithDraft = true; location.href = link.href; }
            });
        });
    });

    // ------------------------------------------------------------------ tools UI
    function openHelp() { FPHelp.open({ tool: tool, empty: isEmpty(), onTry: function (t) { showStart(false); setTool(t); canvas.focus(); } }); }
    var glide = document.getElementById('glide');
    function placeGlide() {
        var icon = root.querySelector('.ed-tool.is-active .icon'), rail = glide.parentNode; if (!icon) return;
        if (!glide.style.width) { glide.style.transition = 'none'; setTimeout(function () { glide.style.transition = ''; }, 400); }   // no slide on arrival
        var a = icon.getBoundingClientRect(), b = rail.getBoundingClientRect();
        glide.style.width = a.width + 'px'; glide.style.height = a.height + 'px';
        glide.style.transform = 'translate(' + (a.left - b.left - rail.clientLeft + rail.scrollLeft) + 'px,' + (a.top - b.top - rail.clientTop + rail.scrollTop) + 'px)';
    }
    window.addEventListener('resize', placeGlide);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeGlide);
    var TOUCHING = window.matchMedia('(hover: none)').matches;
    var HINTS = {
        select: 'Click to select. Drag to move — drag a wall end to stretch it. Drag empty space to pan. Del deletes.',
        wall: 'Drag to draw a wall, or click corner after corner. Enter finishes; click the first corner to close a room.',
        room: 'Drag to draw a rectangular room with four walls, or click inside closed walls to fill them.',
        door: 'Click on a wall to add a door.',
        window: 'Click on a wall to add a window.',
        furniture: 'Pick an item in Assets, then click on the plan to place it.',
        label: 'Click where the label should go.',
        dim: 'Drag to measure a distance.',
        draw: 'Drag to sketch freehand over the plan.',
        pan: 'Drag to move around. Scroll or pinch to zoom.'
    };
    if (TOUCHING) { HINTS.select = 'Tap to select. Drag to move it, or drag empty space to move the plan.'; HINTS.wall = 'Drag to draw a wall, or tap corner after corner. Tap the first corner again to close the room.'; HINTS.pan = 'Drag to move around. Pinch to zoom.'; HINTS.room = HINTS.room.replace('click', 'tap'); ['door', 'window', 'label'].forEach(function (k) { HINTS[k] = HINTS[k].replace('Click', 'Tap'); }); HINTS.furniture = HINTS.furniture.replace('click', 'tap'); }
    var TOOL_NAMES = { select: 'Select', wall: 'Wall', room: 'Room', door: 'Door', window: 'Window', furniture: 'Assets', label: 'Label', dim: 'Measure', draw: 'Draw', pan: 'Pan' };
    var sketchStyle = { color: '#e53935', w: 4 };
    var hintEl = document.getElementById('hint'), hintTimer;
    function flashHint(text) { hintEl.textContent = text; hintEl.hidden = false; clearTimeout(hintTimer); hintTimer = setTimeout(function () { hintEl.hidden = true; }, 4500); }
    function setTool(t) {
        if (draft && t !== tool) { if (draft.kind === 'wall') finishWallDraft(false); draft = null; }
        tool = t;
        if (startEl && !startEl.hidden) showStart(false);
        root.querySelectorAll('[data-tool]').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-tool') === t); });
        placeGlide();
        canvas.className = 'tool-' + t;
        document.getElementById('status-tool').textContent = TOOL_NAMES[t] || t;
        showShapes();
        flashHint(HINTS[t]);
        if (t === 'furniture') openLibrary(); else if (!pendingSymbol) document.getElementById('library').hidden = true;
        if (t !== 'furniture') pendingSymbol = null;
        render();
    }
    root.querySelectorAll('[data-tool]').forEach(function (b) { b.addEventListener('click', function () { setTool(b.getAttribute('data-tool')); }); });
    function setStatus(wp) {
        var t = 'X ' + (wp.x < 0 ? '−' : '') + fmtLen(Math.abs(wp.x)) + '    Y ' + (wp.y < 0 ? '−' : '') + fmtLen(Math.abs(wp.y));
        if (draft && draft.kind === 'wall' && draft.pts.length && hoverPt) t += '    Length ' + fmtLen(dist(draft.pts[draft.pts.length - 1], hoverPt));
        document.getElementById('status').textContent = t;
    }

    // ------------------------------------------------------------------ library
    var libCats = document.getElementById('lib-cats'), libGrid = document.getElementById('lib-grid'), libSearch = document.getElementById('lib-search');
    // Two tabs as in the Android app: line drawings and coloured pictures.
    var libTab = 'shapes', activeCat = null, libTabs = document.getElementById('lib-tabs');
    function inTab(c) { return (c.id.indexOf('colored-') === 0) === (libTab === 'colored'); }
    function showTab(t) {
        libTab = t; activeCat = (LIBRARY.find(inTab) || {}).id || null;
        libTabs.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lib') === t)); });
    }
    showTab('shapes');
    libTabs.addEventListener('click', function (ev) { var b = ev.target.closest('[data-lib]'); if (b) { showTab(b.getAttribute('data-lib')); renderLibrary(); libGrid.parentNode.scrollTop = 0; } });
    function renderLibrary() {
        var q = libSearch.value.trim().toLowerCase();
        libCats.innerHTML = LIBRARY.filter(inTab).map(function (c) { return '<button type="button" data-cat="' + c.id + '" class="' + (c.id === activeCat && !q ? 'is-active' : '') + '">' + FP.esc(c.name) + '</button>'; }).join('');
        var items = [];
        LIBRARY.forEach(function (c) {
            if (!inTab(c) || (!q && c.id !== activeCat)) return;
            c.items.forEach(function (it) { if (!q || it.label.toLowerCase().indexOf(q) !== -1 || c.name.toLowerCase().indexOf(q) !== -1) items.push({ cat: c.id, it: it }); });
        });
        libGrid.innerHTML = items.slice(0, 200).map(function (x) {
            var active = pendingSymbol && pendingSymbol.from === x.cat + '/' + x.it.file;
            return '<button type="button" class="ed-lib-item' + (active ? ' is-active' : '') + '" data-cat="' + x.cat + '" data-file="' + FP.esc(x.it.file) + '"><img loading="lazy" alt="" src="' + SYMBOL_BASE + x.cat + '/' + encodeURIComponent(x.it.file) + '">' + FP.esc(x.it.label) + '</button>';
        }).join('') || '<p>No matches here. Try the ' + (libTab === 'shapes' ? 'Colored' : 'Shapes') + ' tab.</p>';
    }
    libCats.addEventListener('click', function (ev) { var b = ev.target.closest('[data-cat]'); if (!b) return; activeCat = b.getAttribute('data-cat'); libSearch.value = ''; renderLibrary(); });
    libSearch.addEventListener('input', renderLibrary);
    libGrid.addEventListener('click', function (ev) {
        var b = ev.target.closest('.ed-lib-item'); if (!b) return;
        var cat = b.getAttribute('data-cat'), file = b.getAttribute('data-file');
        var c = LIBRARY.find(function (x) { return x.id === cat; }), it = c.items.find(function (x) { return x.file === file; });
        // Library sizes come from the mobile app's symbol scale; ×2.5 gives real-world centimetres (a bed is ~200 × 125 cm).
        // "as": the same picture under the name that has a 3D model.
        pendingSymbol = { from: cat + '/' + file, cat: it.as ? 'template' : cat, file: it.as || file, label: it.label, w: Math.round(it.w * SYMBOL_SCALE), h: Math.round(it.h * SYMBOL_SCALE) };
        if (tool !== 'furniture') { tool = 'furniture'; root.querySelectorAll('[data-tool]').forEach(function (x) { x.classList.toggle('is-active', x.getAttribute('data-tool') === 'furniture'); }); }
        flashHint('Click on the plan to place “' + it.label + '”.');
        if (window.matchMedia('(max-width: 760px)').matches) document.getElementById('library').hidden = true;
        renderLibrary();
    });
    function wideScreen() { return window.matchMedia('(min-width: 1181px)').matches; }
    function openLibrary() {
        document.getElementById('library').hidden = false;
        if (!wideScreen()) { root.classList.remove('show-side'); sideForced = false; }
        renderLibrary();
    }

    // ------------------------------------------------------------------ properties panel
    var props = document.getElementById('props'), propsBody = document.getElementById('props-body'), propsTitle = document.getElementById('props-title');
    function field(label, html) { return '<div class="ed-row"><label>' + label + '</label>' + html + '</div>'; }
    function num(name, value, step) { return '<input type="number" step="' + (step || 'any') + '" min="0" name="' + name + '" value="' + value + '">'; }
    function showProps() {
        var obj = sel && (sel.type === 'all' ? {} : find(sel.type, sel.id));
        if (!obj) { props.hidden = true; planInfo.hidden = false; if (!sideForced) root.classList.remove('show-side'); return; }
        if (!wideScreen()) document.getElementById('library').hidden = true;
        planInfo.hidden = !wideScreen(); root.classList.add('show-side');
        var u = lenInputUnit(), html = '';
        if (sel.type === 'all') {
            propsTitle.textContent = 'Everything';
            html = '<p style="font-size:12.5px">Drag the plan to move everything at once.</p>';
        } else if (sel.type === 'sketch') {
            propsTitle.textContent = 'Drawing';
            html = field('Line width (cm)', num('sw', obj.w, 1)) + field('Colour', '<div class="ed-swatches">' + LABEL_COLORS.map(function (c) { return '<button type="button" data-color="' + c + '" style="background:' + c + '" class="' + (obj.color === c && !obj.pic ? 'is-active' : '') + '" aria-label="Colour ' + c + '"></button>'; }).join('') + '</div>');
        } else if (sel.type === 'wall') {
            propsTitle.textContent = 'Wall';
            html = '<div class="ed-row-2">' + field('Length (' + u + ')', num('length', toInputLen(wallLen(obj)))) + field('Thickness (cm)', num('t', obj.t, 1)) + '</div>' +
                '<p style="font-size:12.5px">Drag the round handles on the plan to move a wall end; connected walls follow.</p>' +
                '<button type="button" class="ed-small-btn" data-act="split">Add bend point</button>';
        } else if (sel.type === 'room') {
            propsTitle.textContent = 'Room';
            html = field('Name', '<input name="name" maxlength="40" value="' + FP.esc(obj.name || '') + '">') +
                '<div class="ed-row-2">' + field('Width (' + u + ')', num('rw', toInputLen(box(obj).w))) + field('Length (' + u + ')', num('rh', toInputLen(box(obj).h))) + '</div>' +
                field('Area', '<div style="font:400 1.4rem var(--serif);color:var(--navy)">' + fmtArea(polyArea(obj.pts)) + '</div>') +
                field('Floor colour', '<div class="ed-swatches">' + COLORS.map(function (c) { return '<button type="button" data-color="' + c + '" style="background:' + c + '" class="' + (obj.color === c && !obj.pic ? 'is-active' : '') + '" aria-label="Colour ' + c + '"></button>'; }).join('') + '</div>') + '<button type="button" class="ed-small-btn" data-act="floor">Floor picture</button>';
        } else if (sel.type === 'opening') {
            propsTitle.textContent = obj.kind === 'door' ? 'Door' : 'Window';
            html = field('Width (' + u + ')', num('w', toInputLen(obj.w))) +
                (obj.kind === 'door' ? '<div class="ed-actions-row" style="margin-top:0"><button type="button" class="ed-small-btn" data-act="flip">Flip side</button><button type="button" class="ed-small-btn" data-act="hinge">Swap hinge</button></div>' : '');
        } else if (sel.type === 'item') {
            propsTitle.textContent = obj.label || 'Item';
            html = '<div class="ed-row-2">' + field('Width (' + u + ')', num('w', toInputLen(obj.w))) + field('Depth (' + u + ')', num('h', toInputLen(obj.h))) + '</div>' +
                field('Rotation (°)', num('rot', obj.rot || 0, 1)) +
                '<div class="ed-actions-row" style="margin-top:0"><button type="button" class="ed-small-btn" data-act="rotl">Rotate left</button><button type="button" class="ed-small-btn" data-act="rotr">Rotate right</button><button type="button" class="ed-small-btn" data-act="dup">Duplicate</button></div>';
        } else if (sel.type === 'label') {
            propsTitle.textContent = 'Label';
            html = field('Text', '<input name="text" maxlength="80" value="' + FP.esc(obj.text) + '">') + field('Size (cm)', num('size', obj.size, 1)) +
                '<button type="button" class="ed-small-btn" data-act="label">Edit label style</button>';
        } else if (sel.type === 'dim') {
            propsTitle.textContent = 'Measurement';
            html = field('Length', '<div style="font:400 1.4rem var(--serif);color:var(--navy)">' + fmtLen(Math.hypot(obj.x2 - obj.x1, obj.y2 - obj.y1)) + '</div>');
        }
        html += '<div class="ed-actions-row">' + (sel.type === 'all' ? '' : '<button type="button" class="ed-small-btn" data-act="lock" aria-pressed="' + !!obj.locked + '">' + (obj.locked ? 'Unlock' : 'Lock') + '</button>') + '<button type="button" class="ed-small-btn danger" data-act="delete">Delete</button></div>';
        propsBody.innerHTML = html; props.hidden = false;
        if (obj.locked) propsBody.querySelectorAll('input, button:not([data-act=lock])').forEach(function (b) { b.disabled = true; });
        highlightRoomList();
    }
    propsBody.addEventListener('change', function (ev) {
        var obj = sel && find(sel.type, sel.id), el = ev.target; if (!obj || !el.name) return;
        record();
        if (sel.type === 'room' && (el.name === 'rw' || el.name === 'rh')) {
            var size = fromInputLen(el.value), bx = box(obj); if (size && size >= 20) resizeRoom(obj, el.name === 'rw' ? size : bx.w, el.name === 'rh' ? size : bx.h);
        } else if (el.name === 'sw') { var sw = parseFloat(el.value); if (sw >= 1 && sw <= 100) sketchStyle.w = obj.w = sw; }
        else if (sel.type === 'wall' && el.name === 'length') {
            var L = fromInputLen(el.value), cur = wallLen(obj);
            if (L && cur) { var oldB = wallB(obj); moveEndpoint(oldB, { x: obj.x1 + (obj.x2 - obj.x1) / cur * L, y: obj.y1 + (obj.y2 - obj.y1) / cur * L }); }
        } else if (sel.type === 'wall' && el.name === 't') { var t = parseFloat(el.value); if (t >= 2 && t <= 100) obj.t = t; }
        else if (el.name === 'name' || el.name === 'text') { var v = el.value.trim(); if (v) obj[el.name] = v; }
        else if (el.name === 'rot') { obj.rot = ((parseFloat(el.value) || 0) % 360 + 360) % 360; }
        else if (el.name === 'size') { var s = parseFloat(el.value); if (s >= 5 && s <= 300) obj.size = s; }
        else if (el.name === 'w' || el.name === 'h') {
            var val = fromInputLen(el.value);
            if (val) {
                if (sel.type === 'opening') { var ww = getWall(obj.wall); obj.w = Math.min(val, ww ? wallLen(ww) - 4 : val); }
                else obj[el.name] = val;
            }
        }
        showProps(); changed();
    });
    propsBody.addEventListener('click', function (ev) {
        if (sel && sel.type === 'all' && ev.target.closest('[data-act=delete]')) { deleteSelection(); return; }
        var obj = sel && find(sel.type, sel.id); if (!obj) return;
        var sw = ev.target.closest('[data-color]');
        if (sw) { record(); obj.color = sw.getAttribute('data-color'); if (sel.type === 'sketch') sketchStyle.color = obj.color; if (sel.type === 'room') delete obj.pic; showProps(); changed(); return; }
        var b = ev.target.closest('[data-act]'); if (!b) return;
        var a = b.getAttribute('data-act');
        if (a === 'delete') { deleteSelection(); return; }
        if (a === 'label') { editLabel(obj); return; }
        if (a === 'floor') { showFloors(obj); return; }
        if (a === 'split') { splitWall(obj); showProps(); return; }
        if (a === 'lock') { record(); if (obj.locked) delete obj.locked; else obj.locked = true; showProps(); changed(); return; }
        record();
        if (a === 'flip') obj.flip = !obj.flip;
        if (a === 'hinge') obj.hinge = !obj.hinge;
        if (a === 'rotl') obj.rot = ((obj.rot || 0) + 270) % 360;
        if (a === 'rotr') obj.rot = ((obj.rot || 0) + 90) % 360;
        if (a === 'dup') { var copy = JSON.parse(JSON.stringify(obj)); copy.id = uid('i'); delete copy.locked; copy.x += 30; copy.y += 30; plan.items.push(copy); sel = { type: 'item', id: copy.id }; }
        showProps(); changed();
    });
    root.querySelectorAll('[data-close]').forEach(function (b) {
        b.addEventListener('click', function () {
            var id = b.getAttribute('data-close'); document.getElementById(id).hidden = true;
            if (id === 'props') { sel = null; showProps(); render(); }
            if (id === 'library' && tool === 'furniture' && !pendingSymbol) setTool('select');
        });
    });


    // ------------------------------------------------------------------ plan overview sidebar
    var planInfo = document.getElementById('plan-info'), sideForced = false, infoQueued = false;
    function queueInfo() { if (infoQueued) return; infoQueued = true; requestAnimationFrame(function () { infoQueued = false; renderInfo(); }); }
    function renderInfo() {
        var area = 0;
        plan.rooms.forEach(function (r) { if (r.pts.length > 2) area += polyArea(r.pts); });
        var doors = plan.openings.filter(function (o) { return o.kind === 'door'; }).length;
        var stats = [['Total floor area', fmtArea(area)], ['Rooms', plan.rooms.length], ['Walls', plan.walls.length], ['Doors', doors], ['Windows', plan.openings.length - doors], ['Items', plan.items.length]];
        document.getElementById('info-stats').innerHTML = stats.map(function (s) { return '<div><dt>' + s[0] + '</dt><dd>' + s[1] + '</dd></div>'; }).join('');
        var list = document.getElementById('info-rooms');
        list.innerHTML = plan.rooms.length ? plan.rooms.map(function (r) {
            return '<li><button type="button" data-room="' + FP.esc(r.id) + '"><i style="background:' + FP.esc(FPFloors[r.pic] || r.color || COLORS[0]) + '"></i><span>' + FP.esc(r.name || 'Room') + '</span><small>' + fmtArea(polyArea(r.pts)) + '</small></button></li>';
        }).join('') : '<li class="ed-empty">No rooms yet. Use the <strong>Room</strong> tool, or close a loop of walls.</li>';
        highlightRoomList(); renderCost();
        document.getElementById('status-units').textContent = (settings.units === 'imperial' ? 'Feet & inches' : 'Metres') + '  ·  Snap ' + (settings.snap ? 'on' : 'off') + '  ·  Grid ' + (settings.grid ? 'on' : 'off');
    }
    // ------------------------------------------------------------------ material costs (Android: CostEstimator.kt)
    var costTables = null, costEl = document.getElementById('cost');
    /** Length of every wall and room edge, counting a stretch that two of them share only once. */
    function wallRuns() {
        var lines = {}, total = 0, volume = 0, add = function (a, b, t) {
            var L = dist(a, b); if (L < 1) return;
            var dx = (b.x - a.x) / L, dy = (b.y - a.y) / L; if (dx < -1e-6 || (Math.abs(dx) <= 1e-6 && dy < 0)) { dx = -dx; dy = -dy; }
            var off = -a.x * dy + a.y * dx, s = a.x * dx + a.y * dy, e = b.x * dx + b.y * dy, key = Math.round(Math.atan2(dy, dx) * 200) + '/' + Math.round(off / 3);
            (lines[key] = lines[key] || []).push([Math.min(s, e), Math.max(s, e), t]);
        };
        plan.walls.forEach(function (w) { add(wallA(w), wallB(w), w.t); });
        plan.rooms.forEach(function (r) { r.pts.forEach(function (p, i) { add(p, r.pts[(i + 1) % r.pts.length], settings.wallThickness); }); });
        Object.keys(lines).forEach(function (k) {
            var at = -Infinity; lines[k].sort(function (a, b) { return a[0] - b[0] || b[2] - a[2]; }).forEach(function (r) { var free = r[1] - Math.max(at, r[0]); if (free > 0) { total += free; volume += free * r[2]; at = r[1]; } });
        });
        return { length: total, thickness: total ? volume / total : 0 };
    }
    /** Quantities and prices for walls and finishes; h = wall height in cm. */
    function costOf(table, h) {
        var floor = 0; plan.rooms.forEach(function (r) { floor += polyArea(r.pts) / 1e4; });
        var runs = wallRuns(), holes = plan.openings.reduce(function (s, o) { return s + o.w * (o.kind === 'door' ? 200 : 120); }, 0);
        var face = Math.max(0, runs.length * h - holes) / 1e4, plaster = face * 2, brick = face * runs.thickness / 100;
        // [quantity in the unit the price is for, unit]. Prices come per m² or sq ft, per litre or gallon.
        var per = function (unit) { return { sqft: 10.7639, gallon: 1 / 3.78541 }[unit] || 1; };
        return [['Floor tiles', 'tile', floor * 1.1], ['Paint', 'paint', plaster * 2 / 10], ['Bricks', 'brick', Math.ceil(brick * 500 - 1e-9)], ['Cement', 'cement', Math.ceil(brick * 1.4 + plaster * .1 - 1e-9)], ['Sand', 'sand', brick * .35 + plaster * .025]]
            .filter(function (l) { return l[2] > 0 && table.prices[l[1]]; }).map(function (l) { var p = table.prices[l[1]], q = l[2] * per(p[1]); return { name: l[0], quantity: q, unit: p[1], total: q * p[0] }; });
    }
    function renderCost() {
        if (!costEl.open) return;
        if (!costTables) {
            costTables = [];
            fetch(costEl.getAttribute('data-prices')).then(function (r) { return r.json(); }).then(function (t) {
                costTables = t; var land = (navigator.language || '').split('-')[1];
                settings.costRegion = settings.costRegion || { PK: 'pakistan_karachi', IN: 'india_mumbai', GB: 'uk_london', US: 'us_california' }[land] || 'default';
                document.getElementById('cost-region').innerHTML = t.map(function (x) { return '<option value="' + x.id + '">' + FP.esc(x.region) + ' (' + x.currency + ')</option>'; }).join('');
                document.getElementById('cost-region').value = settings.costRegion; document.getElementById('cost-height').value = (settings.costHeight || 220) / 100; renderCost();
            }).catch(function () { costTables = null; });
            return;
        }
        var table = costTables.find(function (t) { return t.id === settings.costRegion; }) || costTables[0]; if (!table) return;
        var lines = costOf(table, settings.costHeight || 220), money = function (v) { return new Intl.NumberFormat(undefined, { style: 'currency', currency: table.currency, maximumFractionDigits: 0 }).format(v); };
        document.getElementById('cost-lines').innerHTML = lines.length ? lines.map(function (l) { return '<tr><th scope="row">' + l.name + '</th><td>' + l.quantity.toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' ' + ({ sqm: 'm²', sqft: 'sq ft' }[l.unit] || l.unit) + '</td><td>' + money(l.total) + '</td></tr>'; }).join('') +
            '<tr class="is-total"><th scope="row" colspan="2">Estimated total</th><td>' + money(lines.reduce(function (s, l) { return s + l.total; }, 0)) + '</td></tr>' : '<tr><td>Draw rooms or walls to see a materials estimate.</td></tr>';
        document.getElementById('cost-note').textContent = 'Rough guide for walls and finishes only (no foundations, roof, fixtures or labour). Prices updated ' + table.updated + '.';
    }
    costEl.addEventListener('toggle', renderCost);
    costEl.addEventListener('change', function (ev) {
        if (ev.target.id === 'cost-region') settings.costRegion = ev.target.value;
        if (ev.target.id === 'cost-height') { var h = parseFloat(ev.target.value) * 100; if (h >= 100 && h <= 1000) settings.costHeight = h; }
        FP.saveSettings(settings); renderCost();
    });

    // ------------------------------------------------------------------ version history
    function showVersions() {
        var list = FPStore.versions(plan.id);
        FPUI.show({ title: 'Version history', icon: 'clock', sub: plan.name, sheet: true, body: list.length ? '<ul class="ed-versions">' + list.map(function (v, i) {
            var n = (v.plan.rooms || []).length;
            return '<li><canvas aria-hidden="true"></canvas><span><b>' + FP.esc(new Date(v.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })) + '</b><small>' + n + (n === 1 ? ' room' : ' rooms') + '</small></span><button type="button" class="ed-small-btn" data-answer="v' + i + '">Restore</button></li>';
        }).join('') + '</ul><p class="ed-version-note">Kept in this browser only.</p>' : '<p>No earlier versions yet. Versions are kept when you save, at most one every five minutes (up to 20), in this browser.</p>',
            setup: function (d) { d.querySelectorAll('.ed-versions canvas').forEach(function (c, i) { FPUI.thumb(c, list[i].plan, 6); }); }
        }).then(function (a) {
            if (!a) return;
            record(); var id = plan.id, made = plan.createdAt; plan = normalizePlan(JSON.parse(JSON.stringify(list[+a.slice(1)].plan))); plan.id = id; plan.createdAt = made;
            document.getElementById('plan-name').value = plan.name; sel = null; draft = null; showProps(); fit(); changed(); flashHint('Version restored. Undo brings the newer one back.');
        });
    }
    // ------------------------------------------------------------------ floor pictures (Android: FloorBackgroundDialog.kt)
    /** For one room, or without it for every room, and those drawn later. */
    function showFloors(room) {
        var made = room ? [] : closedLoops();
        if (!room && !plan.rooms.length && !made.length) { flashHint('Draw a room first, then choose a floor.'); return; }
        var now = room ? room.pic : plan.floorPic, base = FP.url('/assets/app/floors/');
        FPUI.show({ title: 'Floor background', icon: 'layers', sub: room ? room.name || 'Room' : 'All rooms', sheet: true, body: '<div class="ed-floors"><button type="button" data-answer="none" aria-pressed="' + !now + '"><i></i>None</button>' +
            Object.keys(FPFloors).map(function (n, i) { return '<button type="button" data-answer="' + n + '" aria-pressed="' + (+n === now) + '" aria-label="Floor B' + (i + 1) + '"><i style="background-image:url(' + base + n + '.jpg)"></i>B' + (i + 1) + '</button>'; }).join('') + '</div>' }).then(function (a) {
            if (!a || (a !== 'none' && !FPFloors[a])) return;
            record(); var n = a === 'none' ? null : +a, put = function (o, k) { if (n) o[k] = n; else delete o[k]; };
            if (room) { var r = find('room', room.id); if (r) put(r, 'pic'); }
            else { put(plan, 'floorPic'); if (n) made.forEach(function (l) { newRoom(l.pts); }); plan.rooms.forEach(function (r) { if (!r.locked) put(r, 'pic'); }); }
            showProps(); changed();
        });
    }
    function highlightRoomList() {
        document.querySelectorAll('#info-rooms [data-room]').forEach(function (b) { b.classList.toggle('is-active', !!sel && sel.type === 'room' && sel.id === b.getAttribute('data-room')); });
    }
    document.getElementById('info-rooms').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-room]'); if (!b) return;
        var r = find('room', b.getAttribute('data-room')); if (!r) return;
        sel = { type: 'room', id: r.id }; setTool('select'); hintEl.hidden = true;
        var c = centroid(r.pts), sp = toScreen(c.x, c.y);
        view.x += W / 2 - sp.x; view.y += H / 2 - sp.y;
        showProps(); render();
    });
    function syncSettingsUi() {
        root.querySelectorAll('[data-setting]').forEach(function (c) { c.checked = !!settings[c.getAttribute('data-setting')]; });
        document.getElementById('set-units').value = settings.units;
        document.getElementById('set-wall').value = settings.wallThickness;
        document.getElementById('quick-unit').textContent = settings.units === 'imperial' ? 'ft' : 'm';
    }
    function settingsChanged() { FP.saveSettings(settings); syncSettingsUi(); renderInfo(); render(); if (sel) showProps(); }
    root.querySelectorAll('[data-setting]').forEach(function (c) { c.addEventListener('change', function () { settings[c.getAttribute('data-setting')] = c.checked; settingsChanged(); }); });
    document.getElementById('set-units').addEventListener('change', function (ev) { settings.units = ev.target.value === 'imperial' ? 'imperial' : 'metric'; settingsChanged(); });
    document.getElementById('set-wall').addEventListener('change', function (ev) { var t = parseFloat(ev.target.value); if (t >= 2 && t <= 100) settings.wallThickness = t; settingsChanged(); });

    // ------------------------------------------------------------------ start panel (new plans)
    var startEl = document.getElementById('start');
    function showStart(on) { startEl.hidden = !on; if (on) { var f = startEl.querySelector('[data-start]'); if (f) f.focus({ preventScroll: true }); } }
    startEl.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-start]'); if (!b) return;
        var what = b.getAttribute('data-start');
        showStart(false);
        if (what === 'room' || what === 'wall') setTool(what);
        else flashHint('Pick a tool on the left to start drawing. Your plan saves automatically.');
    });
    document.getElementById('quick-room').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var f = ev.target, k = settings.units === 'imperial' ? 30.48 : 100;
        var w = parseFloat(f.w.value) * k, l = parseFloat(f.l.value) * k;
        if (!(w >= 50 && l >= 50 && w <= 20000 && l <= 20000)) { flashHint('Enter a width and length between 0.5 and 200.'); return; }
        record();
        var pts = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: l }, { x: 0, y: l }];
        for (var i = 0; i < 4; i++) addWall(pts[i], pts[(i + 1) % 4]);
        plan.rooms.push({ id: uid('r'), pts: pts, name: 'Living Room', color: COLORS[1] });
        showStart(false); fit(); changed(); canvas.focus();
        flashHint('Room created. Add doors and windows from the toolbar, or drag a wall end to reshape it.');
    });
    document.getElementById('start-import').addEventListener('change', function (ev) {
        var file = ev.target.files[0]; if (!file) return;
        FPStore.importFile(file, function (saved) { if (saved) location.href = FP.url('/app/editor?plan=' + encodeURIComponent(saved.id)); });
    });
    canvas.addEventListener('pointerdown', function () { if (!startEl.hidden) showStart(false); }, true);

    // ------------------------------------------------------------------ export (the dialog and files are in export.js)
    function planFile() {
        if (!FPAuth.user()) { readName(); keepDraft(); FP.downloadBlob(new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' }), exportHost.fileBase() + '.json'); }
        else { if (saveNow() === false) return false; FPStore.download(plan.id); }
        return true;
    }
    var exportHost = {
        plan: function () { return plan; }, bounds: bounds, draw: drawPlan, labelPoint: labelPoint, polyArea: polyArea, fmtLen: fmtLen, fmtArea: fmtArea,
        imperial: function () { return settings.units === 'imperial'; }, planFile: planFile,
        fileBase: function () { return (plan.name || 'floor-plan').replace(/[^\w\- ]+/g, '_'); }
    };
    function openExport() {
        readName();
        if (isEmpty() || !bounds()) { flashHint('Draw something first — the plan is empty.'); return; }
        FPExport.open(exportHost);
    }

    // ------------------------------------------------------------------ commands
    root.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-cmd]'); if (!b) return;
        var cmd = b.getAttribute('data-cmd');
        if (cmd === 'undo') undo();
        else if (cmd === 'redo') redo();
        else if (cmd === 'fit') fit();
        else if (cmd === 'save') { if (isEmpty() && !savedOnce) flashHint('Draw something first — the plan is empty.'); else finishAndSave(); }
        else if (cmd === 'export') openExport();
        else if (cmd === 'info') { sideForced = !root.classList.contains('show-side'); root.classList.toggle('show-side', sideForced); if (sideForced) document.getElementById('library').hidden = true; }
        else if (cmd === 'view3d') {
            if (!plan.walls.length && !plan.rooms.length) { flashHint('Draw some walls or rooms first, then open the 3D view.'); return; }
            // Signed out: show the draft kept in this tab instead of asking to sign in first.
            if (!FPAuth.user() && !savedOnce) { keepDraft(); leavingWithDraft = true; location.href = FP.url('/app/3d?draft=1'); return; }
            if (saveNow() === false) return;
            location.href = FP.url('/app/3d?plan=' + encodeURIComponent(plan.id));
        }
        else if (cmd === 'help') openHelp();
        else if (cmd === 'clear') clearCanvas();
        else if (cmd === 'select-all') selectAll();
        else if (cmd === 'versions') showVersions();
        else if (cmd === 'floor') showFloors();
        else if (cmd === 'delete') { if (sel) deleteSelection(); else flashHint('Select something to delete.'); }
        else if (cmd === 'zoom-in') zoomAt({ x: W / 2, y: H / 2 }, 1.25);
        else if (cmd === 'zoom-out') zoomAt({ x: W / 2, y: H / 2 }, 1 / 1.25);
    });
    document.getElementById('plan-name').addEventListener('change', function () { readName(); if (savedOnce || !isEmpty()) scheduleSave(); });

    // ------------------------------------------------------------------ start
    var params = new URLSearchParams(location.search), planId = params.get('plan');
    if (planId) {
        var loaded = FPStore.get(planId);
        if (loaded) {
            plan = normalizePlan(loaded); savedOnce = true;
            setSaveState('saved', 'Saved'); document.getElementById('plan-name').value = plan.name || 'Untitled plan';
        } else {
            // Not downloaded to this browser yet: fetch the account's plans, then open it.
            // Until then (or if it really is missing) the URL must not point at that plan.
            try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
            var notFound = function () { flashHint('That plan was not found in this browser. Starting a new plan.'); };
            if (FPAuth.user()) {
                flashHint('Loading this plan from your account…');
                FPSync.pull().then(function () {
                    var later = FPStore.get(planId);
                    if (!later) { notFound(); return; }
                    if (!isEmpty() || savedOnce) return;   // the user already started drawing
                    plan = normalizePlan(later); savedOnce = true; undoStack = []; redoStack = [];
                    setSaveState('saved', 'Saved'); document.getElementById('plan-name').value = plan.name || 'Untitled plan';
                    try { history.replaceState(null, '', location.pathname + '?plan=' + encodeURIComponent(plan.id)); } catch (e) { /* ignore */ }
                    showStart(false); fit(); updateButtons(); renderInfo(); render(); hintEl.hidden = true;
                });
            } else notFound();
        }
    } else {
        // A drawing made while signed out (kept for this tab only).
        var kept = null; try { kept = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) { kept = null; }
        if (kept && Array.isArray(kept.walls)) {
            plan = normalizePlan(kept);
            if (kept.name) document.getElementById('plan-name').value = kept.name;
            if (FPAuth.user()) saveNow(); else setSaveState('signin', 'Sign in to save');
        }
    }
    // Templates → Use this template: open the plan the picture shows as a new plan of the user's own.
    var templateKey = !planId && params.get('template'), phoneSource = !planId && !templateKey && params.get('phone'), phoneId = params.get('id') || '';
    // Saved Plans → From your phone: one floor of the app's plan, as a website copy. Nothing is saved
    // until something is changed here, and the phone's plan is never touched.
    function openPhonePlan() {
        try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
        var stop = function () { if (isEmpty()) showStart(true); };
        if (!FPAuth.user()) { FPAuth.open('Sign in to open the plans from your phone.'); stop(); return; }
        flashHint('Opening the plan from your phone…');
        FPPhone.load(phoneSource, phoneId).then(function (found) {
            if (!found.floors.length) throw new Error('This plan is empty.');
            var floor = found.floors.length === 1 ? Promise.resolve(0) : FPUI.show({
                title: 'Choose a floor', icon: 'cube', message: 'The website shows one floor at a time.',
                body: '<div class="ed-floors">' + found.floors.map(function (n, i) { return '<button type="button" data-answer="f' + i + '">' + FP.esc(n) + '</button>'; }).join('') + '</div>'
            }).then(function (a) { return a === null ? null : +a.slice(1); });
            return floor.then(function (f) {
                if (f === null) return null;
                var id = FPPhone.copyId(phoneSource, phoneId, f), copy = FPStore.get(id);
                if (!copy) return open(found, f, id);
                return FPUI.show({
                    title: 'Open your website copy?', icon: 'pencil', message: 'You already changed this plan here. Your copy may differ from the plan on your phone.',
                    buttons: [{ id: 'phone', text: 'Phone’s plan' }, { id: 'copy', text: 'My copy', kind: 'main' }]
                }).then(function (a) {
                    if (a === 'copy') location.href = FP.url('/app/editor?plan=' + encodeURIComponent(id));
                    else if (a === 'phone') open(found, f, null);        // becomes a second copy when it is changed
                    else stop();
                });
            });
        }).then(function (r) { if (r === null) stop(); }).catch(function (e) { flashHint(e.message || 'This plan could not be opened.'); stop(); });
        function open(found, f, id) {
            var made = found.convert(f);
            plan = normalizePlan(made.plan); if (id) plan.id = id;
            savedOnce = false; sel = null; undoStack = []; redoStack = [];
            document.getElementById('plan-name').value = plan.name;
            showStart(false); fit(); updateButtons(); renderInfo(); render();
            setSaveState('new', 'From your phone');
            flashHint('Changes are saved as a copy here. The plan on your phone stays as it is.' + (made.lost ? ' Freehand drawings are not shown.' : ''));
        }
    }
    function openTemplate() {
        // From here on a reload shows the plan as the user left it, not the template again.
        try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
        flashHint('Opening the template…');
        FPTemplates.load(templateKey).then(function (p) {
            plan = normalizePlan(p); savedOnce = false; sel = null; undoStack = []; redoStack = [];
            document.getElementById('plan-name').value = plan.name;
            showStart(false); fit(); updateButtons(); renderInfo(); render(); hintEl.hidden = true;
            if (FPAuth.user()) saveNow(); else scheduleSave();
        }).catch(function () { flashHint('This template could not be opened. Check your connection and try again.'); if (isEmpty()) showStart(true); });
    }
    window.addEventListener('resize', resize);
    resize();
    fit();
    updateButtons();
    syncSettingsUi();
    renderInfo();
    setTool('select'); hintEl.hidden = true;
    if (phoneSource) openPhonePlan();
    else if (templateKey && !isEmpty() && !savedOnce) {
        // A drawing that was never saved is still open in this tab.
        FPUI.show({
            title: 'Replace your drawing?', icon: 'pencil', message: 'You have a drawing that isn’t saved. Opening this template replaces it. Sign in to save it first.',
            buttons: [{ id: 'keep', text: 'Keep my drawing' }, { id: 'ok', text: 'Open template', kind: 'main' }]
        }).then(function (a) { if (a === 'ok') openTemplate(); else try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ } });
    } else if (templateKey) openTemplate();
    else if (isEmpty()) showStart(true);
    // Saved Plans → Export opens the plan with the export menu showing.
    if (params.get('export') && !isEmpty()) {
        try { history.replaceState(null, '', location.pathname + '?plan=' + encodeURIComponent(plan.id)); } catch (e) { /* ignore */ }
        root.querySelector('[data-cmd=export]').click();
    }
    // Expose for automated checks.
    window.FPEditor = { plan: function () { return plan; }, setTool: setTool, fit: fit, save: saveNow, exportHost: exportHost };
})();
