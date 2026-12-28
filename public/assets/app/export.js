/*
 * Export dialog of the editor and its files: PDF, PNG, JPEG, SVG, 2D DXF, 3D DXF, 3D picture and the
 * plan file. The CAD files follow the Android app (PlanVectorizer, SvgWriter, DxfWriter, PlanSolids).
 * The 3D ones come from the 3D page, opened out of sight, so they show what the 3D view shows.
 *
 * FPExport.open(host): host is the editor's side of it (see "export" in editor.js).
 */
(function () {
    'use strict';
    // id, name, colour, what it is for (export_about_* in the Android app), icon
    var KEY = 'fpd_export', FORMATS = [
        ['pdf', 'PDF', '#d32f2f', 'A page to print or send.', '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'],
        ['png', 'PNG', '#2e7d32', 'A sharp picture of the page.', '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>'],
        ['jpeg', 'JPEG', '#c25700', 'A small picture for quick sharing.', '<rect x="7" y="3" width="14" height="14" rx="2"/><path d="M17 21H5a2 2 0 0 1-2-2V7m18 6-4-4-8 8"/>'],
        ['svg', 'SVG', '#00796b', 'Stays sharp at any size, for design programs.', '<path d="M5 19 12 5l7 14"/><circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/>'],
        ['dxf', '2D DXF', '#3949ab', 'Flat drawing for AutoCAD and other CAD programs.', '<path d="M3 21V3l18 18Z"/><path d="M8 16v-4l4 4Z"/>'],
        ['dxf3d', '3D DXF', '#5e35b1', 'The whole building in 3D, for CAD programs.', '<path d="M3 11 12 4l9 7v9H3Z"/><path d="M9 20v-6h6v6"/>'],
        ['3d', '3D', '#8e24aa', 'A picture of your home in 3D.', '<path d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7Z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/>'],
        ['json', 'Plan file', '#455a64', 'Back up the plan or move it to another browser.', '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/>']
    ];
    var SHEETS = ['pdf', 'png', 'jpeg'], SOLID = ['dxf3d', '3d'];
    // id, name, meaning, colour, icon, the formats that have it
    var OPTIONS = [
        ['measurements', 'Include measurements', 'Lengths and room areas', '#1e88e5', '<path d="M2 8h20v8H2Z"/><path d="M6 8v4M10 8v3M14 8v4M18 8v3"/>', ['pdf', 'png', 'jpeg', 'svg', 'dxf']],
        ['grid', 'Show grid', 'Grid lines behind the plan', '#00897b', '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>', SHEETS],
        ['title', 'Title block', 'Plan name, date and scale', '#8e24aa', '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>', SHEETS],
        ['scale', 'Print to scale', 'A4 at a standard scale (1:50, 1:100…)', '#fb8c00', '<path d="M3 21V3l18 18Z"/><path d="M8 16v-4l4 4Z"/>', ['pdf']]
    ];
    var SHOWN = [['2D', true, false], ['3D', false, true], ['2D + 3D', true, true]];
    var DEFAULTS = { format: 'pdf', measurements: true, grid: true, plan2d: true, view3d: false, title: true, scale: false };
    var esc = function (s) { return String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

    // ---------------------------------------------------------------- vector drawing (centimetres, y down)
    var LAYERS = [['ROOMS', 8, '#5A5A5A'], ['FLOORS', 9, '#9E9E9E'], ['WALLS', 7, '#212121'], ['DOORS', 5, '#1E88E5'], ['WINDOWS', 4, '#00ACC1'], ['FURNITURE', 6, '#5C6BC0'], ['TEXT', 7, '#141414'], ['DIMENSIONS', 1, '#E53935']];
    var TEXT = 18, DIM_OFFSET = 60;

    function vectorize(host, o) {
        var plan = host.plan(), shapes = [], xs = [], ys = [];
        var line = function (layer, pts, closed) { shapes.push({ layer: layer, pts: pts, closed: !!closed }); pts.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); };
        var text = function (layer, s, x, y, size) { if (String(s || '').trim()) { shapes.push({ layer: layer, text: String(s), x: x, y: y, size: size }); xs.push(x); ys.push(y); } };
        // A box around the line a→b, t thick, with both ends moved out by 'more'.
        var band = function (ax, ay, bx, by, t, more) {
            var L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy * t / 2, ny = ux * t / 2, ex = ux * more, ey = uy * more;
            return [[ax - ex + nx, ay - ey + ny], [bx + ex + nx, by + ey + ny], [bx + ex - nx, by + ey - ny], [ax - ex - nx, ay - ey - ny]];
        };
        plan.rooms.forEach(function (r) {
            var at = host.labelPoint(r);
            line('ROOMS', r.pts.map(function (p) { return [p.x, p.y]; }), true);
            text('TEXT', r.name || 'Room', at.x, at.y, TEXT);
            if (o.measurements) text('TEXT', host.fmtArea(host.polyArea(r.pts)), at.x, at.y + TEXT * 1.4, TEXT * .8);
        });
        var walls = {};
        plan.walls.forEach(function (w) {
            if (Math.hypot(w.x2 - w.x1, w.y2 - w.y1) < 1) return;
            walls[w.id] = w; line('WALLS', band(w.x1, w.y1, w.x2, w.y2, w.t || 15, (w.t || 15) / 2), true);   // the ends close the corners, as drawn
        });
        plan.openings.forEach(function (op) {
            var w = walls[op.wall]; if (!w) return;
            var L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
            var cx = w.x1 + ux * L * op.t, cy = w.y1 + uy * L * op.t, h = op.w / 2, layer = op.kind === 'window' ? 'WINDOWS' : 'DOORS';
            line(layer, band(cx - ux * h, cy - uy * h, cx + ux * h, cy + uy * h, w.t || 15, 0), true);
            if (op.kind === 'window') line(layer, [[cx - ux * h, cy - uy * h], [cx + ux * h, cy + uy * h]]);
            else {
                var hs = op.hinge ? -1 : 1, side = op.flip ? -1 : 1, hx = cx - ux * h * hs, hy = cy - uy * h * hs;
                line(layer, [[hx, hy], [hx - uy * op.w * side, hy + ux * op.w * side]]);
            }
        });
        plan.items.forEach(function (i) {
            var a = (i.rot || 0) * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
            line('FURNITURE', [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (c) { var x = c[0] * i.w / 2, y = c[1] * i.h / 2; return [i.x + x * cs - y * sn, i.y + x * sn + y * cs]; }), true);
            text('FURNITURE', i.label, i.x, i.y, TEXT * .7);
        });
        plan.labels.forEach(function (l) { text('TEXT', l.text, l.x, l.y, l.size || TEXT); });
        (plan.sketches || []).forEach(function (s) { line('TEXT', s.pts.map(function (p) { return [p.x, p.y]; })); });
        plan.dims.forEach(function (d) {
            var L = Math.hypot(d.x2 - d.x1, d.y2 - d.y1) || 1;
            line('DIMENSIONS', [[d.x1, d.y1], [d.x2, d.y2]]);
            text('DIMENSIONS', host.fmtLen(L), (d.x1 + d.x2) / 2 - (d.y2 - d.y1) / L * TEXT, (d.y1 + d.y2) / 2 + (d.x2 - d.x1) / L * TEXT, TEXT);
        });
        if (o.measurements && (plan.walls.length || plan.rooms.length)) {
            // The whole building, wall centre to wall centre like the lengths in the editor.
            var px = [], py = [];
            plan.walls.forEach(function (w) { px.push(w.x1, w.x2); py.push(w.y1, w.y2); });
            plan.rooms.forEach(function (r) { r.pts.forEach(function (p) { px.push(p.x); py.push(p.y); }); });
            var x0 = Math.min.apply(null, px), x1 = Math.max.apply(null, px), y0 = Math.min.apply(null, py), y1 = Math.max.apply(null, py);
            line('DIMENSIONS', [[x0, y0 - DIM_OFFSET], [x1, y0 - DIM_OFFSET]]); text('DIMENSIONS', host.fmtLen(x1 - x0), (x0 + x1) / 2, y0 - DIM_OFFSET - TEXT * .8, TEXT);
            line('DIMENSIONS', [[x0 - DIM_OFFSET, y0], [x0 - DIM_OFFSET, y1]]); text('DIMENSIONS', host.fmtLen(y1 - y0), x0 - DIM_OFFSET - TEXT * 2.5, (y0 + y1) / 2, TEXT);
        }
        var M = 50;
        return { shapes: shapes, x0: Math.min.apply(null, xs) - M, y0: Math.min.apply(null, ys) - M, x1: Math.max.apply(null, xs) + M, y1: Math.max.apply(null, ys) + M };
    }

    function svg(d, title, linesOnly) {
        var n = function (v) { return v.toFixed(1); }, w = d.x1 - d.x0, h = d.y1 - d.y0;
        var out = ['<?xml version="1.0" encoding="UTF-8"?>',
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + [d.x0, d.y0, w, h].map(n).join(' ') + '" width="' + n(w * 10) + 'mm" height="' + n(h * 10) + 'mm">',
            '<title>' + esc(title) + '</title>', '<rect x="' + n(d.x0) + '" y="' + n(d.y0) + '" width="' + n(w) + '" height="' + n(h) + '" fill="#FFFFFF"/>'];
        LAYERS.forEach(function (l) {
            var own = d.shapes.filter(function (s) { return s.layer === l[0]; }); if (!own.length) return;
            // Openings are white inside so they show as gaps in the solid walls.
            var fill = { ROOMS: '#E3F2FD', WALLS: '#212121', DOORS: '#FFFFFF', WINDOWS: '#FFFFFF' }[l[0]] || 'none';
            if (linesOnly) fill = 'none';             // the preview of a DXF, which has no fills
            out.push('<g id="' + l[0].toLowerCase() + '" stroke="' + l[2] + '" stroke-width="2" fill="' + fill + '" font-family="sans-serif" stroke-linejoin="round">');
            own.forEach(function (s) {
                if (s.pts) out.push('  <' + (s.closed ? 'polygon' : 'polyline') + ' points="' + s.pts.map(function (p) { return n(p[0]) + ',' + n(p[1]); }).join(' ') + '"' + (s.closed ? '' : ' fill="none"') + '/>');
                else out.push('  <text x="' + n(s.x) + '" y="' + n(s.y) + '" font-size="' + n(s.size) + '" text-anchor="middle" dominant-baseline="middle" stroke="none" fill="' + l[2] + '">' + esc(s.text) + '</text>');
            });
            out.push('</g>');
        });
        return out.concat('</svg>', '').join('\n');
    }

    // ---------------------------------------------------------------- DXF: AutoCAD R12 text, millimetres, y up
    function dxf(min, max, body) {
        var out = [], pair = function (code, v) { out.push(code, v); }, num = function (v) { return (Math.abs(v) < .005 ? 0 : v).toFixed(2); };
        var point = function (c, x, y, z) { pair(10 + c, num(x * 10)); pair(20 + c, num(-y * 10)); pair(30 + c, num((z || 0) * 10)); };
        pair(0, 'SECTION'); pair(2, 'HEADER'); pair(9, '$ACADVER'); pair(1, 'AC1009'); pair(9, '$INSUNITS'); pair(70, 4);
        pair(9, '$EXTMIN'); point(0, min[0], max[1], min[2]); pair(9, '$EXTMAX'); point(0, max[0], min[1], max[2]); pair(0, 'ENDSEC');
        pair(0, 'SECTION'); pair(2, 'TABLES'); pair(0, 'TABLE'); pair(2, 'LAYER'); pair(70, LAYERS.length);
        LAYERS.forEach(function (l) { pair(0, 'LAYER'); pair(2, l[0]); pair(70, 0); pair(62, l[1]); pair(6, 'CONTINUOUS'); });
        pair(0, 'ENDTAB'); pair(0, 'ENDSEC'); pair(0, 'SECTION'); pair(2, 'ENTITIES');
        body(pair, point, num);
        pair(0, 'ENDSEC'); pair(0, 'EOF');
        return out.join('\n') + '\n';
    }
    // R12 text is ASCII: everything else (², Arabic, Hindi…) becomes \U+XXXX.
    function ascii(s) { return s.replace(/[\r\n]+/g, ' ').replace(/[^ -~]/g, function (c) { return '\\U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'); }); }

    function dxf2d(d) {
        return dxf([d.x0, d.y0, 0], [d.x1, d.y1, 0], function (pair, point, num) {
            d.shapes.forEach(function (s) {
                if (s.text !== undefined) {
                    pair(0, 'TEXT'); pair(8, s.layer); point(0, s.x, s.y); pair(40, num(s.size * 10)); pair(1, ascii(s.text)); pair(72, 1); pair(73, 2); point(1, s.x, s.y);
                } else if (s.pts.length === 2) { pair(0, 'LINE'); pair(8, s.layer); point(0, s.pts[0][0], s.pts[0][1]); point(1, s.pts[1][0], s.pts[1][1]); }
                else {
                    pair(0, 'POLYLINE'); pair(8, s.layer); pair(66, 1); point(0, 0, 0); pair(70, s.closed ? 1 : 0);
                    s.pts.forEach(function (p) { pair(0, 'VERTEX'); pair(8, s.layer); point(0, p[0], p[1]); });
                    pair(0, 'SEQEND'); pair(8, s.layer);
                }
            });
        });
    }
    /** faces: [{ layer, pts: 3 or 4 × [x, y, z] }] in plan centimetres, z up. */
    function dxf3d(faces) {
        var min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
        faces.forEach(function (f) { f.pts.forEach(function (p) { p.forEach(function (v, i) { min[i] = Math.min(min[i], v); max[i] = Math.max(max[i], v); }); }); });
        return dxf(min, max, function (pair, point) {
            faces.forEach(function (f) {
                pair(0, '3DFACE'); pair(8, f.layer);
                for (var i = 0; i < 4; i++) { var p = f.pts[Math.min(i, f.pts.length - 1)]; point(i, p[0], p[1], p[2]); }
            });
        });
    }

    // ---------------------------------------------------------------- the 3D page, out of sight
    // The 3D page reads the plan from this window. One stays open as long as the export screen does.
    // open3D().api() resolves to its { picture(w, h), faces() }.
    function open3D() {
        var frame = null, ready = null, api = null;
        return {
            api: function () {
                return ready || (ready = new Promise(function (resolve, reject) {
                    var fail = function () { ready = null; if (frame) frame.remove(); frame = null; reject(new Error('The 3D view could not be opened in this browser.')); };
                    var timer = setTimeout(fail, 45000);
                    frame = document.createElement('iframe'); frame.title = '3D export'; frame.tabIndex = -1; frame.setAttribute('aria-hidden', 'true');
                    frame.style.cssText = 'position:fixed;left:-3000px;top:0;width:1200px;height:900px;border:0;visibility:hidden';
                    frame.onload = function () { clearTimeout(timer); api = frame && frame.contentWindow && frame.contentWindow.FP3D; if (api) resolve(api); else fail(); };
                    frame.src = FP.url('/app/3d?export=1');
                    document.body.appendChild(frame);
                }));
            },
            close: function () { if (api) api.dispose(); if (frame) frame.remove(); frame = ready = api = null; }
        };
    }

    // ---------------------------------------------------------------- pictures and pages
    var SCALES = [20, 25, 50, 75, 100, 125, 200, 250, 500, 1000], DPI = 200, A4 = [1654, 2339];
    function sheet(w, h) { var c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return c; }

    /** Draws the plan into a box of the sheet; returns { s, ratio } (ratio: 1:ratio, when to scale). */
    function drawPlan(host, x, box, o, toScale) {
        var b = host.bounds(), pad = toScale ? 0 : 80, bw = b.x1 - b.x0 + pad * 2, bh = b.y1 - b.y0 + pad * 2, s = Math.min(box.w / bw, box.h / bh), ratio = null;
        if (toScale) {
            var perCm = DPI / 2.54;
            ratio = SCALES.find(function (n) { return perCm / n <= Math.min((box.w - 120) / bw, (box.h - 120) / bh); }) || null;
            s = ratio ? perCm / ratio : s * .9;
        }
        x.save(); x.beginPath(); x.rect(box.x, box.y, box.w, box.h); x.clip();
        host.draw(x, { s: s, x: box.x + (box.w - (b.x0 + b.x1) * s) / 2, y: box.y + (box.h - (b.y0 + b.y1) * s) / 2 },
            { grid: o.grid, selection: false, dims: o.measurements, areas: o.measurements, w: box.x + box.w, h: box.y + box.h, k: Math.max(1, Math.max(bw, bh) * s / 1100) });
        x.restore();
        return { s: s, ratio: ratio };
    }
    function drawTitle(host, x, w, h, k, drawn) {
        x.textBaseline = 'middle'; x.textAlign = 'left';
        x.fillStyle = '#001d36'; x.font = '600 ' + Math.round(h * .36) + 'px "Inter Tight", Inter, sans-serif'; x.fillText(host.plan().name || 'Floor plan', 30 * k, h * .4, w * .68);
        x.fillStyle = '#5f6368'; x.font = '600 ' + Math.round(h * .2) + 'px Inter, sans-serif';
        x.fillText('Floor Plan Designer · ' + new Date().toLocaleDateString() + (drawn && drawn.ratio ? ' · Scale 1:' + drawn.ratio + ' (A4)' : ''), 30 * k, h * .78);
        if (drawn) {                                    // scale bar: 1 m or 3 ft
            var len = (host.imperial() ? 91.44 : 100) * drawn.s, bx = w - 30 * k - len, by = h * .55;
            x.fillStyle = '#001d36'; x.fillRect(bx, by, len, 6 * k); x.textAlign = 'center'; x.font = '600 ' + Math.round(h * .18) + 'px Inter, sans-serif';
            x.fillText(host.imperial() ? "3'" : '1 m', bx + len / 2, by - 14 * k);
        }
        x.fillStyle = '#d9dce0'; x.fillRect(0, h - 2 * k, w, 2 * k);
    }
    /** One picture: the plan, the 3D view, or the plan above and 3D below. */
    function picture(host, o, api, maxPx) {
        var b = host.bounds(), bw = b.x1 - b.x0 + 160, bh = b.y1 - b.y0 + 160, s = Math.min(maxPx / bw, maxPx / bh, 4), w = o.plan2d ? bw * s : 1920, planH = o.plan2d ? bh * s : 0;
        if (o.view3d && w < 1200) { s *= 1200 / w; w = 1200; planH = bh * s; }        // a narrow plan still gets a readable 3D view
        var k = Math.max(1, Math.max(w, planH) / 1100), titleH = o.title ? Math.round(90 * k) : 0, viewH = o.view3d ? Math.round(w * .75) : 0;
        var c = sheet(w, planH + titleH + viewH), x = c.getContext('2d'), drawn = null;
        if (o.plan2d) drawn = drawPlan(host, x, { x: 0, y: titleH, w: c.width, h: planH }, o, false);
        if (titleH) drawTitle(host, x, c.width, titleH, k, drawn);
        if (!viewH) return Promise.resolve(c);
        return api.picture(c.width, viewH).then(function (v) { x.drawImage(v, 0, titleH + planH, c.width, viewH); return c; });
    }
    /** A4 pages, turned the way the plan fits best: the plan, then the 3D view. */
    function pages(host, o, api) {
        var b = host.bounds(), wide = b.x1 - b.x0 >= b.y1 - b.y0, margin = 80, list = [];
        var page = function (landscape, fill) {
            var c = sheet(landscape ? A4[1] : A4[0], landscape ? A4[0] : A4[1]), x = c.getContext('2d'), k = 1.6, titleH = o.title ? 144 : 0;
            var done = fill(x, { x: margin, y: margin + titleH, w: c.width - margin * 2, h: c.height - margin * 2 - titleH });
            return Promise.resolve(done).then(function (drawn) {
                if (titleH) { x.save(); x.translate(margin - 30 * k, margin / 2); drawTitle(host, x, c.width - 2 * margin + 60 * k, titleH, k, drawn); x.restore(); }
                list.push(c);
            });
        };
        var first = o.plan2d ? page(wide, function (x, box) { return drawPlan(host, x, box, o, o.scale); }) : Promise.resolve();
        return first.then(function () {
            return o.view3d ? page(true, function (x, box) { return api.picture(Math.round(box.w), Math.round(box.h)).then(function (v) { x.drawImage(v, box.x, box.y, box.w, box.h); return null; }); }) : null;
        }).then(function () { return list; });
    }
    /** Every canvas fills one A4 page as a JPEG picture. */
    function pdf(list) {
        var parts = [], offsets = [], length = 0, add = function (s) { parts.push(s); length += s.length; };
        var obj = function (n, body) { offsets[n] = length; add(n + ' 0 obj\n' + body + '\nendobj\n'); };
        add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
        obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
        obj(2, '<< /Type /Pages /Kids [' + list.map(function (_, i) { return (3 + i * 3) + ' 0 R'; }).join(' ') + '] /Count ' + list.length + ' >>');
        list.forEach(function (c, i) {
            var n = 3 + i * 3, land = c.width > c.height, pw = land ? 841.89 : 595.28, ph = land ? 595.28 : 841.89, jpg = atob(c.toDataURL('image/jpeg', .92).split(',')[1]);
            var draw = 'q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im0 Do Q';
            obj(n, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] /Resources << /XObject << /Im0 ' + (n + 1) + ' 0 R >> >> /Contents ' + (n + 2) + ' 0 R >>');
            obj(n + 1, '<< /Type /XObject /Subtype /Image /Width ' + c.width + ' /Height ' + c.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n' + jpg + '\nendstream');
            obj(n + 2, '<< /Length ' + draw.length + ' >>\nstream\n' + draw + '\nendstream');
        });
        var xref = length, count = offsets.length;
        add('xref\n0 ' + count + '\n0000000000 65535 f \n' + offsets.slice(1).map(function (o) { return String(o).padStart(10, '0') + ' 00000 n \n'; }).join(''));
        add('trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
        var all = parts.join(''), bytes = new Uint8Array(all.length);
        for (var i = 0; i < all.length; i++) bytes[i] = all.charCodeAt(i) & 0xff;
        return new Blob([bytes], { type: 'application/pdf' });
    }
    function blobOf(c, type) { return new Promise(function (ok, no) { c.toBlob(function (b) { if (b) ok(b); else no(new Error('This picture is too large for the browser.')); }, type, .92); }); }

    /** Resolves to { blob, ext }. */
    function make(host, o, session) {
        var own = session ? null : (session = open3D()), name = host.plan().name || 'Floor plan', work;
        var text = function (s, type, ext) { return { blob: new Blob([s], { type: type }), ext: ext }; };
        if (o.format === 'svg') work = Promise.resolve(text(svg(vectorize(host, o), name), 'image/svg+xml', '.svg'));
        else if (o.format === 'dxf') work = Promise.resolve(text(dxf2d(vectorize(host, o)), 'application/dxf', '.dxf'));
        else if (o.format === 'dxf3d') work = session.api().then(function (api) { return text(dxf3d(api.faces()), 'application/dxf', '-3d.dxf'); });
        else if (o.format === '3d') work = session.api().then(function (api) { return api.picture(1920, 1440); }).then(function (c) { return blobOf(c, 'image/png'); }).then(function (b) { return { blob: b, ext: '-3d.png' }; });
        else work = (o.view3d ? session.api() : Promise.resolve(null)).then(function (api) {
            if (o.format === 'pdf') return pages(host, o, api).then(function (l) { return { blob: pdf(l), ext: '.pdf' }; });
            return picture(host, o, api, 3000).then(function (c) { return blobOf(c, o.format === 'png' ? 'image/png' : 'image/jpeg'); }).then(function (b) { return { blob: b, ext: o.format === 'png' ? '.png' : '.jpg' }; });
        });
        if (own) work = work.then(function (f) { own.close(); return f; }, function (e) { own.close(); throw e; });
        return work;
    }
    /** What the file will show, drawn by the same code: canvases or pictures, one per page. */
    function preview(host, o, session) {
        if (SOLID.indexOf(o.format) >= 0) return session.api().then(function (api) { return api.picture(1280, 960); }).then(function (c) { return [c]; });
        if (o.format === 'svg' || o.format === 'dxf') {
            return new Promise(function (ok, no) {
                var img = new Image(), url = URL.createObjectURL(new Blob([svg(vectorize(host, o), '', o.format === 'dxf').replace(/ width="[\d.]+mm" height="[\d.]+mm"/, function (m) { return m.replace(/mm/g, ''); })], { type: 'image/svg+xml' }));
                img.onload = function () { URL.revokeObjectURL(url); ok([img]); }; img.onerror = function () { URL.revokeObjectURL(url); no(new Error('The preview could not be drawn.')); };
                img.src = url;
            });
        }
        if (o.format === 'json') return picture(host, { plan2d: true, view3d: false, title: false, grid: false, measurements: true }, null, 1200).then(function (c) { return [c]; });
        return (o.view3d ? session.api() : Promise.resolve(null)).then(function (api) {
            return o.format === 'pdf' ? pages(host, o, api) : picture(host, o, api, 1400).then(function (c) { return [c]; });
        });
    }

    // ---------------------------------------------------------------- export screen (ExportScreen.kt)
    function read() { try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return Object.assign({}, DEFAULTS); } }
    function ic(paths) { return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>'; }
    var X = '<path d="M18 6 6 18M6 6l12 12"/>', TUNE = '<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h8M16 18h4"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="14" cy="18" r="2"/>';

    function open(host) {
        var o = read(), session = open3D(), busy = false, drawing = 0, timer = null, solid = null, file = null, back = document.activeElement;
        if (!FORMATS.some(function (f) { return f[0] === o.format; })) o.format = 'pdf';
        if (!o.plan2d && !o.view3d) o.plan2d = true;
        var d = document.createElement('dialog');
        d.className = 'ex'; d.setAttribute('aria-labelledby', 'ex-title');
        d.innerHTML = '<header class="ex-bar bp"><button type="button" class="ex-back" data-do="close" aria-label="Back to the editor">' + ic('<path d="m15 18-6-6 6-6"/>') + '</button>' +
            '<h2 id="ex-title">Export<small>' + esc(host.plan().name || 'Untitled plan') + '</small></h2></header>' +
            '<section class="ex-stage" aria-label="Preview"><i class="ex-grid bp-loop" aria-hidden="true"></i><div class="ex-room"><button type="button" class="ex-paper" data-do="zoom" aria-label="Enlarge the preview"><span class="ex-sheets bp-loop"></span></button><i class="ex-wait" hidden></i></div>' +
            '<div class="ex-shown" role="radiogroup" aria-label="What the file shows">' + SHOWN.map(function (s, i) { return '<label><input type="radio" name="shown" value="' + i + '"><span>' + s[0] + '</span></label>'; }).join('') + '</div></section>' +
            '<section class="ex-side" aria-label="Format and options"><div class="ex-formats" role="radiogroup" aria-label="Format">' + FORMATS.map(function (f) {
                return '<label style="--c:' + f[2] + '"><input type="radio" name="format" value="' + f[0] + '"><span>' + ic(f[4]) + f[1] + '</span></label>';
            }).join('') + '</div><p class="ex-about" aria-live="polite"></p>' +
            '<div class="ex-options" id="ex-options"><div class="ex-options-head"><h3>Export options</h3><button type="button" data-do="options" aria-label="Close the options">' + ic(X) + '</button></div>' + OPTIONS.map(function (p) {
                return '<label data-for="' + p[0] + '" style="--c:' + p[3] + '"><i>' + ic(p[4]) + '</i><span><b>' + p[1] + '</b><small>' + p[2] + '</small></span><input type="checkbox" role="switch" name="' + p[0] + '"></label>';
            }).join('') + '</div>' +
            '<div class="ex-done" role="status" hidden></div><div class="ex-go"><button type="button" class="ex-tune" data-do="options" aria-label="Export options" aria-controls="ex-options" aria-expanded="false">' + ic(TUNE) + '</button>' +
            '<button type="button" class="ex-download" data-do="download">' + ic('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>') + '<span></span></button></div></section><div class="ex-scrim" data-do="options"></div>';
        var q = function (s) { return d.querySelector(s); }, paper = q('.ex-paper'), sheets = q('.ex-sheets'), about = q('.ex-about');
        var sheet = window.matchMedia('(max-width: 759px)');                              // the options are a panel of their own
        var format = function () { return FORMATS.find(function (f) { return f[0] === o.format; }); };

        function sync() {
            var f = format(), isSheet = SHEETS.indexOf(o.format) >= 0, any = false;
            q('input[name=format][value="' + o.format + '"]').checked = true;
            d.querySelectorAll('[name=shown]').forEach(function (r) { var s = SHOWN[r.value]; r.checked = s[1] === o.plan2d && s[2] === o.view3d; if (r.checked) q('.ex-shown').style.setProperty('--at', r.value); });
            q('.ex-shown').hidden = !isSheet;
            OPTIONS.forEach(function (p) {
                // Without the drawn plan there is nothing to measure, scale or put a grid behind.
                var row = q('[data-for="' + p[0] + '"]'), has = p[5].indexOf(o.format) >= 0 && !(isSheet && !o.plan2d && p[0] !== 'title');
                row.hidden = !has; row.querySelector('input').checked = o[p[0]]; any = any || has;
            });
            q('.ex-options').hidden = !any; q('.ex-tune').hidden = !any; if (!any) options(false);
            about.textContent = f[3]; about.classList.remove('is-error');
            q('.ex-download span').textContent = busy ? 'Preparing…' : 'Download ' + (o.format === 'json' ? 'plan file' : f[1]);
            q('.ex-download').disabled = busy;
        }
        function options(on) {
            var was = d.classList.contains('show-options'); d.classList.toggle('show-options', on); q('.ex-tune').setAttribute('aria-expanded', String(on));
            if (on) q('.ex-options label:not([hidden]) input').focus(); else if (was && !q('.ex-tune').hidden) q('.ex-tune').focus();
        }
        /** Sizes the pages to fill the room: beside or below each other, whichever is larger. */
        function fit() {
            var list = [].slice.call(sheets.children), room = q('.ex-room').getBoundingClientRect(); if (!list.length || !room.width) return;
            var n = list.length, gap = 14 * (n - 1), ratio = function (c) { return (c.naturalWidth || c.width) / (c.naturalHeight || c.height); };
            var a = Math.max.apply(null, list.map(ratio)), row = Math.min((room.width - gap) / n, room.height * a), col = Math.min(room.width, (room.height - gap) / n * a);
            sheets.style.flexDirection = row >= col ? 'row' : 'column';
            list.forEach(function (c) { var w = Math.max(row, col), r = ratio(c); c.style.width = Math.floor(Math.min(w, w / a * r)) + 'px'; });
        }
        function draw(wait) {
            var mine = ++drawing; clearTimeout(timer); q('.ex-wait').hidden = false;
            timer = setTimeout(function () {
                Promise.resolve().then(function () { return preview(host, o, session); }).then(function (list) {
                    if (mine !== drawing || !d.open) return;
                    var is3D = SOLID.indexOf(o.format) >= 0;
                    sheets.replaceChildren.apply(sheets, list); fit(); q('.ex-wait').hidden = true;
                    // The paper turns over between a flat file and a 3D one.
                    if (solid !== null && solid !== is3D) { paper.classList.remove('is-turning'); void paper.offsetWidth; paper.classList.add('is-turning'); }
                    solid = is3D;
                }).catch(function (e) { if (mine === drawing) { q('.ex-wait').hidden = true; sheets.replaceChildren(); fail(e); } });
            }, wait);
        }
        function fail(e) { about.textContent = (e && e.message) || 'The export did not work. Please try again.'; about.classList.add('is-error'); }
        function done(f) {
            var row = q('.ex-done'), name = f && host.fileBase() + f.ext; file = f && new File([f.blob], name, { type: f.blob.type });
            var viewable = f && /pdf|image/.test(f.blob.type), share = file && navigator.canShare && navigator.canShare({ files: [file] });
            row.innerHTML = ic('<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>') + '<span>Export complete</span>' +
                (viewable ? '<button type="button" data-do="view" aria-label="Open the file" title="Open">' + ic('<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>') + '</button>' : '') +
                (share ? '<button type="button" data-do="share" aria-label="Share the file" title="Share">' + ic('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>') + '</button>' : '');
            row.hidden = false;
        }
        function download() {
            if (busy) return;
            q('.ex-done').hidden = true;
            if (o.format === 'json') { if (host.planFile() !== false) done(null); return; }
            busy = true; sync();
            var chosen = Object.assign({}, o);
            // Let the button repaint before the drawing work starts.
            new Promise(function (r) { setTimeout(r, 30); }).then(function () { return make(host, chosen, session); }).then(function (f) {
                FP.downloadBlob(f.blob, host.fileBase() + f.ext); busy = false; sync(); if (d.open) done(f);
            }).catch(function (e) { busy = false; sync(); fail(e); });
        }
        function zoom() {
            if (!sheets.children.length) return;
            var z = document.createElement('dialog'); z.className = 'ex-zoom'; z.setAttribute('aria-label', 'Preview');
            z.innerHTML = '<button type="button" aria-label="Close the preview">' + ic(X) + '</button><div></div>';
            [].forEach.call(sheets.children, function (c) {
                var copy = c.cloneNode(); if (c.getContext) copy.getContext('2d').drawImage(c, 0, 0);
                copy.removeAttribute('style'); z.lastChild.appendChild(copy);
            });
            z.addEventListener('click', function () { z.close(); }); z.addEventListener('keydown', function (e) { e.stopPropagation(); });
            z.addEventListener('close', function () { z.remove(); });
            document.body.appendChild(z); z.showModal();
        }

        d.addEventListener('change', function (e) {
            var i = e.target; q('.ex-done').hidden = true;
            if (i.name === 'format') { o.format = i.value; i.closest('label').scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
            else if (i.name === 'shown') { o.plan2d = SHOWN[i.value][1]; o.view3d = SHOWN[i.value][2]; }
            else o[i.name] = i.checked;
            try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (x) { /* ignore */ }
            sync(); draw(i.type === 'checkbox' ? 200 : 40);
        });
        d.addEventListener('click', function (e) {
            var b = e.target.closest('[data-do]'), a = b && b.getAttribute('data-do');
            if (a === 'close') d.close();
            else if (a === 'options') options(!d.classList.contains('show-options'));
            else if (a === 'download') download();
            else if (a === 'zoom') zoom();
            else if (a === 'view') { var url = URL.createObjectURL(file); window.open(url, '_blank', 'noopener'); setTimeout(function () { URL.revokeObjectURL(url); }, 60000); }
            else if (a === 'share') navigator.share({ files: [file], title: host.plan().name || 'Floor plan' }).catch(function () { /* closed by the user */ });
        });
        d.addEventListener('keydown', function (e) {
            e.stopPropagation();                                                         // no editor shortcuts underneath
            if (e.key === 'Escape' && sheet.matches && d.classList.contains('show-options')) { e.preventDefault(); options(false); }
        });
        window.addEventListener('resize', fit);
        d.addEventListener('close', function () { drawing++; clearTimeout(timer); window.removeEventListener('resize', fit); session.close(); d.remove(); if (back && back.focus) back.focus(); });
        document.body.appendChild(d); sync(); d.showModal();
        q('input[name=format]:checked').focus(); q('input[name=format]:checked').closest('label').scrollIntoView({ block: 'nearest', inline: 'nearest' });
        draw(0);
    }

    window.FPExport = { open: open, make: make, defaults: DEFAULTS };
})();
