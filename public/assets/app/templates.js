/*
 * Turns a template into an editable plan. templates/plans.json is an exact copy of the Android
 * app's "plan tempelates/plans.json" (keyed by picture name): copy it again when Android changes
 * it, never edit it here. Rooms there share edges; the editor needs separate walls, so edges on
 * the same line are merged into one wall and every door and window is placed on its wall.
 */
(function () {
    'use strict';
    var SOURCE = document.currentScript.getAttribute('data-plans');
    var WALL = 15;
    // Android symbol → [file in symbols/template, name]
    var ITEMS = {
        'Kitchen/Asset 27': ['refrigerator', 'Refrigerator'],
        'Kitchen/Asset 32': ['kitchen-sink', 'Kitchen sink'],
        'Kitchen/Asset 33': ['stove', 'Stove'],
        'Kitchen/Asset 45': ['table-square-4', 'Table, 4 chairs'],
        'Kitchen/Asset 49': ['table-bar-3', 'Table, 3 chairs'],
        'Kitchen/Asset 50': ['table-round-2', 'Round table, 2 chairs'],
        'Kitchen/Asset 51': ['table-6', 'Table, 6 chairs'],
        'Kitchen/Asset 7': ['kitchen-corner', 'Corner kitchen counter'],
        'Kitchen/Asset 8': ['kitchen-line', 'Kitchen counter'],
        'Room/Asset 114': ['chairs-pair', 'Chairs with small table'],
        'Room/Asset 116': ['bed-single', 'Single bed'],
        'Washroom/Asset 145': ['shower', 'Shower'],
        'Washroom/Sink (4)': ['washbasin', 'Sink'],
        'Washroom/bathtub': ['bathtub', 'Bathtub'],
        'Washroom/flush toilet': ['toilet', 'Toilet'],
        'living_room/Living Room 21': ['plant', 'Plant'],
        'living_room/Living Room 22': ['palm', 'Plant'],
        'living_room/Living Room 25': ['armchair', 'Armchair'],
        'living_room/Living Room 26': ['sofa', 'Sofa'],
        'living_room/Living Room 27': ['desk', 'Desk'],
        'living_room/Living Room 29': ['tv', 'TV'],
        'living_room/Living Room 32': ['sofa-red', 'Sofa'],
        'living_room/Living Room 33': ['coffee-table', 'Coffee table'],
        'living_room/Living Room 35': ['bed-double', 'Double bed'],
        'living_room/Living Room 36': ['bed-double-dark', 'Double bed'],
        'living_room/Living Room 37': ['bed-queen', 'Double bed'],
        'living_room/Living Room 38': ['wardrobe-dark', 'Wardrobe'],
        'living_room/Living Room 39': ['wardrobe', 'Wardrobe'],
        'living_room/Living Room 9': ['desk-corner', 'Desk']
    };
    var ROOMS = {
        bedroom: 'Bedroom', bathroom: 'Bathroom', kitchen: 'Kitchen', living_kitchen: 'Living & Kitchen', dining: 'Dining Room',
        hall: 'Hall', office: 'Office', balcony: 'Balcony', garden: 'Garden', storage: 'Storage', laundry: 'Laundry', stairs: 'Stairs'
    };

    /**
     * A web plan from rooms whose edges are their walls: [{ id, pts, name, color, t }], t = wall
     * thickness or 0 for none. Edges on the same line become one wall. Returns { plan, place }, where
     * place(room index, edge index, at, kind, width, id) puts a door or window on that room's edge.
     */
    function assemble(name, rooms) {
        var plan = { version: 1, name: name, walls: [], rooms: [], openings: [], items: [], labels: [], dims: [] }, lines = {}, slanted = {};
        var addWall = function (x1, y1, x2, y2, t) {
            var w = { id: 'w' + plan.walls.length, x1: x1, y1: y1, x2: x2, y2: y2, t: t };
            plan.walls.push(w); return w;
        };
        var near = function (v) { return Math.round(v * 10) / 10; };
        var edges = rooms.map(function (r) {
            plan.rooms.push({ id: r.id, pts: r.pts, name: r.name, color: r.color });
            return r.pts.map(function (a, k) {
                var b = r.pts[(k + 1) % r.pts.length], e = { a: a, b: b, wall: null };
                if (!r.t || (near(a.x) === near(b.x) && near(a.y) === near(b.y))) return e;
                var axis = near(a.y) === near(b.y) ? 'h' : near(a.x) === near(b.x) ? 'v' : null;
                if (!axis) {
                    var ends = [near(a.x) + ',' + near(a.y), near(b.x) + ',' + near(b.y)].sort().join(' ');
                    e.wall = slanted[ends] || (slanted[ends] = addWall(a.x, a.y, b.x, b.y, r.t)); return e;
                }
                var from = axis === 'h' ? a.x : a.y, to = axis === 'h' ? b.x : b.y, key = axis + near(axis === 'h' ? a.y : a.x);
                (lines[key] = lines[key] || []).push({ e: e, t: r.t, lo: Math.min(from, to), hi: Math.max(from, to) });
                return e;
            });
        });
        Object.keys(lines).forEach(function (key) {
            var run = [], hi = -Infinity, at = parseFloat(key.slice(1));
            var flush = function () {
                if (!run.length) return;
                var lo = run[0].lo, t = Math.max.apply(null, run.map(function (s) { return s.t; }));
                var w = key[0] === 'h' ? addWall(lo, at, hi, at, t) : addWall(at, lo, at, hi, t);
                run.forEach(function (s) { s.e.wall = w; }); run = [];
            };
            lines[key].sort(function (p, q) { return p.lo - q.lo; }).forEach(function (s) {
                if (s.lo > hi) { flush(); hi = s.hi; }
                run.push(s); hi = Math.max(hi, s.hi);
            });
            flush();
        });
        var place = function (ri, ei, at, kind, width, id) {
            var list = edges[ri], e = list && list[ei % list.length], w = e && e.wall; if (!w) return null;
            var L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
            var x = e.a.x + (e.b.x - e.a.x) * at, y = e.a.y + (e.b.y - e.a.y) * at;
            var out = { id: id, kind: kind, wall: w.id, t: ((x - w.x1) * ux + (y - w.y1) * uy) / L, w: width };
            // As in the app, a door hangs at the start of its edge and opens to that edge's right-hand side
            // (into the room). The merged wall may run the other way.
            if (kind === 'door') out.flip = out.hinge = (e.b.x - e.a.x) * ux + (e.b.y - e.a.y) * uy < 0;
            plan.openings.push(out); return out;
        };
        return { plan: plan, place: place };
    }
    /** The website's symbol for an app asset path: { cat, file, label }, or null. */
    function symbol(path) {
        var slug = function (s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); };
        var p = String(path || '').replace(/^assets\//, ''), m = /^(.+)\/([^\/]+)\.(svg|png)$/i.exec(p); if (!m) return null;
        if (m[1].indexOf('colored assets/') === 0) {
            var own = ITEMS[m[1].slice(15) + '/' + m[2]];
            if (own && m[3].toLowerCase() === 'svg') return { cat: 'template', file: own[0] + '.svg', label: own[1] };
            return { cat: 'colored-' + slug(m[1].slice(15)), file: slug(m[2]) + '.' + m[3].toLowerCase(), label: '' };
        }
        return { cat: slug(m[1].split('/').pop()), file: slug(m[2]) + '.svg', label: m[2] };
    }
    var FOLDERS = ('colored-living-room colored-sofa-sets colored-washroom colored-kitchen colored-cars colored-door colored-room number-gates communication architecture dishwashers electrical appliance ' +
        'furniture linegates bathtub cooking windows basic custom garden stairs tables toilet doors gates posts rooms sinks desk havc pool').split(' ');
    /** The same for an iPhone picture name such as "colored_living_room_living_room_36". */
    function symbolByName(name) {
        var n = String(name || '').replace(/_/g, '-'), cat = FOLDERS.find(function (f) { return n.indexOf(f + '-') === 0; }); if (!cat) return null;
        var file = n.slice(cat.length + 1), own = Object.keys(ITEMS).find(function (k) { return ('colored/' + k).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '') === n; });
        return own ? { cat: 'template', file: ITEMS[own][0] + '.svg', label: ITEMS[own][1] } : { cat: cat, file: file + '.svg', label: '' };
    }
    function build(src, name) {
        var total = {}, seen = {};
        src.rooms.forEach(function (r) { total[r.kind] = (total[r.kind] || 0) + 1; });
        var made = assemble(name, src.rooms.map(function (r, ri) {
            var pts = [], n = seen[r.kind] = (seen[r.kind] || 0) + 1, numbered = r.kind === 'bedroom' || r.kind === 'bathroom';
            for (var i = 0; i < r.corners.length; i += 2) pts.push({ x: r.corners[i], y: r.corners[i + 1] });
            return { id: 'r' + ri, pts: pts, name: (ROOMS[r.kind] || 'Living Room') + (numbered && total[r.kind] > 1 ? ' ' + n : ''), color: '#' + r.floor.toLowerCase(), t: WALL };
        }));
        src.openings.forEach(function (o, i) { made.place(o.room, o.edge, o.at, o.type === 'door' ? 'door' : 'window', o.width, 'o' + i); });
        src.items.forEach(function (it, i) {
            var s = ITEMS[it.asset.replace(/^colored assets\//, '').replace(/\.svg$/, '')];
            if (s) made.plan.items.push({ id: 'i' + i, cat: 'template', file: s[0] + '.svg', label: s[1], x: it.x, y: it.y, w: it.w, h: it.h, rot: it.turn || 0 });
        });
        return made.plan;
    }

    window.FPTemplates = {
        /** key: "2bed-3" (the picture's file name). Resolves to a plan without an id. */
        load: function (key) {
            var m = /^(\d)bed-(\d+)$/.exec(key);
            if (!m) return Promise.reject(new Error('Unknown template'));
            return fetch(SOURCE).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (all) {
                var src = all[m[1] + ' bed FloorPlan ' + m[2]];
                if (!src) throw new Error('Unknown template');
                return build(src, m[1] + ' Bed Apartment - Plan ' + m[2]);
            });
        },
        build: build, assemble: assemble, symbol: symbol, symbolByName: symbolByName
    };
})();
