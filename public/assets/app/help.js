/* Help for the 2D editor: a tutorial whose lessons are acted out on a small plan, and short tips
 * (Android: HelpTutorialSheet.kt, DrawingLesson.kt). The lessons show the web editor's own controls:
 * a mouse pointer with clicks and shortcuts, or a hand that taps on touch screens.
 * FPHelp.open({ tool, onTry }) opens it at the lesson for the tool in use. */
(function () {
    'use strict';
    var TOUCH = window.matchMedia('(pointer: coarse)').matches;
    var STILL = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var CLICK = TOUCH ? 'tap' : 'click', CLICKC = TOUCH ? 'Tap' : 'Click';
    var LOOP_MS = 7000, SW = 320, SH = 200, TAP = .1;
    var BLUE = '#1e6ff0', VIOLET = '#5b5bf0', INK = '#1f3a5f', HAND = '#22324a', PAPER = '#f4f8ff', TINT = 'rgba(30,111,240,.12)';
    var key = function (k) { return TOUCH ? '' : ' (' + k + ')'; };

    // ---------------------------------------------------------------- the pointer: [time, x, y] stops, clicks and holds (0–1)
    var TO_TOOL = [[0, 262, 150], [.08, 160, 178], [.12, 160, 178]];
    var CORNERS = [[72, 32], [236, 26], [250, 136], [84, 142]], CORNER_TAPS = [.2, .32, .44, .56, .7];
    var LESSONS = [
        { id: 'room', tool: 'room', title: 'Draw a room', text: CLICKC + ' Room' + key('R') + ', then drag from one corner to the opposite one. All four walls are added for you.',
          path: TO_TOOL.concat([[.26, 78, 36], [.32, 78, 36], [.64, 244, 138], [.7, 244, 138], [.86, 285, 160]]), taps: [TAP], holds: [.3, .68] },
        { id: 'wall', tool: 'wall', title: 'Build walls', text: CLICKC + ' Wall' + key('W') + ', then ' + CLICK + ' each corner. ' + CLICKC + ' the first corner again to close the room' + (TOUCH ? '.' : ', or press Enter to stop. Hold Shift for straight lines.'),
          path: TO_TOOL.concat([].concat.apply([], CORNERS.concat([CORNERS[0]]).map(function (p, i) { return [[CORNER_TAPS[i] - .02, p[0], p[1]], [CORNER_TAPS[i] + .02, p[0], p[1]]]; })), [[.85, 280, 120]]), taps: [TAP].concat(CORNER_TAPS), holds: [] },
        { id: 'door', tool: 'door', title: 'Add doors and windows', text: CLICKC + ' Door' + key('D') + ' or Window' + key('N') + ', then ' + CLICK + ' a wall. In Properties you can set the width, or flip which way a door opens.',
          path: TO_TOOL.concat([[.36, 150, 140], [.44, 150, 140], [.66, 285, 160]]), taps: [TAP, .4], holds: [] },
        { id: 'furniture', tool: 'furniture', title: 'Add furniture', text: CLICKC + ' Assets' + key('F') + ' and pick an item, then ' + CLICK + ' the plan to place it. Search to find things quickly.',
          path: TO_TOOL.concat([[.24, 40, 76], [.32, 40, 76], [.5, 176, 84], [.58, 176, 84], [.78, 285, 160]]), taps: [TAP, .28, .54], holds: [] },
        { id: 'edit', tool: 'select', title: 'Move and edit', text: CLICKC + ' Select' + key('V') + ', then ' + CLICK + ' something on the plan and drag it. Properties lets you resize, rotate, colour, duplicate or delete it' + (TOUCH ? '.' : '. The [ and ] keys turn an item.'),
          path: TO_TOOL.concat([[.24, 122, 84], [.4, 122, 84], [.68, 200, 100], [.72, 200, 100], [.88, 285, 150]]), taps: [TAP, .27], holds: [.4, .7] },
        { id: 'stretch', tool: 'select', title: 'Stretch a wall', text: 'With Select, ' + CLICK + ' a wall and drag one of its round ends. Walls and rooms joined to it follow. Type an exact length in Properties.',
          path: TO_TOOL.concat([[.25, 200, 60], [.3, 200, 60], [.36, 244, 60], [.42, 244, 60], [.68, 266, 26], [.72, 266, 26], [.88, 290, 130]]), taps: [TAP, .28], holds: [.4, .7] },
        { id: 'dim', tool: 'dim', title: 'Measure', text: CLICKC + ' Measure' + key('M') + ', then drag between two points to see the distance. Choose metres or feet under Display.',
          path: TO_TOOL.concat([[.26, 84, 118], [.32, 84, 118], [.56, 236, 118], [.62, 236, 118], [.82, 285, 160]]), taps: [TAP], holds: [.3, .6] },
        { id: 'label', tool: 'label', title: 'Add a label', text: CLICKC + ' Label' + key('T') + ', then ' + CLICK + ' where it should go. Type your text and choose its size, colour and background. ' + (TOUCH ? 'Double-tap' : 'Double-click') + ' a label to change it.',
          path: TO_TOOL.concat([[.24, 160, 86], [.32, 160, 86], [.42, 230, 128], [.9, 285, 160]]), taps: [TAP, .28], holds: [] },
        { id: 'move', title: 'Moving around', text: TOUCH ? 'Pinch with two fingers to zoom in and out. With Select, drag one finger on empty space to move the plan.' : 'Scroll to zoom in and out. Drag empty space with Select to move the plan, or hold Space and drag with any tool.',
          path: TOUCH ? [[0, 180, 80], [.12, 180, 80], [.4, 236, 36], [.46, 236, 36], [.56, 210, 150], [.6, 210, 150], [.86, 130, 128], [.9, 130, 128]] : [[0, 180, 90], [.46, 180, 90], [.56, 262, 156], [.6, 262, 156], [.86, 182, 134], [.9, 182, 134]], taps: [], holds: TOUCH ? [.1, .44, .6, .88] : [.6, .88] },
        { id: 'save', title: 'Save & export', text: CLICKC + ' Save to name your plan and keep it in your account. See it in 3D, or export it: PDF, pictures, SVG, or DXF for CAD programs.',
          path: [[0, 200, 150], [.14, 288, 30], [.2, 288, 30], [.44, 288, 92], [.5, 288, 92], [.7, 262, 170]], taps: [.17, .47], holds: [] }
    ];
    var TIPS = [
        ['Getting started', [['pencil', 'Draw', ['Pick a tool, then draw on the plan. Undo and Redo fix mistakes at any time.', 'New walls snap to the grid and to each other. Turn snapping off under Display.', 'Start from a photo or a description with the AI tools.']]]],
        ['Drawing', [['wall', 'Walls', TOUCH ? ['Tap point after point to chain walls together.', 'Set how thick new walls are under Display.'] : ['Click point after point to chain walls together. Double-click or press Enter to stop.', 'Hold Shift to keep lines straight.', 'Set how thick new walls are under Display.']]]],
        ['Selecting & editing', [['cursor', 'Selecting', [CLICKC + ' an element to select it, then drag to move it.', 'Set exact wall lengths, door widths and item sizes in Properties.'].concat(TOUCH ? [] : ['Press Delete to remove the selection and Esc to clear it.'])]]],
        ['Saving & sharing', [['save', 'Save & export', ['Signed in, your plan saves by itself as you draw.', 'Signed out, your drawing stays in this tab until you sign in or close it.', 'Find your plans on every computer you sign in to, under Saved Plans.']]]]
    ];
    if (!TOUCH) TIPS.push(['Keyboard', [['keys', 'Shortcuts', ['V Select, H Pan, W Wall, R Room, D Door, N Window', 'F Assets, T Label, M Measure, P Draw', 'Ctrl+A Select all', 'Ctrl+Z Undo, Ctrl+Y Redo, Ctrl+S Save, ? Help', '+ and − zoom, Space and drag moves the plan']]]]);

    // ---------------------------------------------------------------- drawing
    var smooth = function (x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    function pointer(l, t) {
        var p = l.path, i = 0; while (i < p.length - 1 && p[i + 1][0] < t) i++;
        if (i >= p.length - 1) return [p[i][1], p[i][2]];
        var k = smooth((t - p[i][0]) / (p[i + 1][0] - p[i][0]));
        return [p[i][1] + (p[i + 1][1] - p[i][1]) * k, p[i][2] + (p[i + 1][2] - p[i][2]) * k];
    }
    function press(l, t) {
        for (var i = 0; i < l.holds.length; i += 2) if (t >= l.holds[i] && t <= l.holds[i + 1]) return 1;
        return l.taps.reduce(function (m, x) { return Math.max(m, 1 - Math.abs(t - x) / .03); }, 0);
    }
    // The real button's icon, so the lesson points at what is on screen.
    function toolIcon(sel) {
        var svg = document.querySelector(sel); if (!svg) return null;
        var path = new Path2D();
        svg.querySelectorAll('path').forEach(function (e) { path.addPath(new Path2D(e.getAttribute('d'))); });
        svg.querySelectorAll('rect').forEach(function (e) { path.rect(+e.getAttribute('x'), +e.getAttribute('y'), +e.getAttribute('width'), +e.getAttribute('height')); });
        return path;
    }
    var CHECK = new Path2D('M20 6 9 17l-5-5');
    var ARROW = new Path2D('M0 0V17.5L4.6 13.4L7.6 20L10.6 18.7L7.7 12.2H13.8Z');
    // A hand with one finger out; its fingertip is at 0,0.
    var FINGER = new Path2D('M-3.4 1.4A3.4 3.4 0 0 1 3.4 1.4V11L14 13.4A4 4 0 0 1 17 17.8L15.4 26A5 5 0 0 1 10.5 30H0.5A5 5 0 0 1 -3.2 28.3L-11 19.6A2.6 2.6 0 0 1 -7.2 16L-3.4 18.6Z');

    function scene(c, l, t, icons, playing) {
        var part = function (a, b) { return smooth((t - a) / (b - a)); }, at = pointer(l, t);
        var poly = function (pts, fill, alpha, open) {
            c.save(); c.beginPath(); pts.forEach(function (p, i) { c[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); if (!open) c.closePath();
            if (fill) { c.fillStyle = fill; c.fill(); }
            c.globalAlpha = alpha == null ? 1 : alpha; c.strokeStyle = INK; c.lineWidth = 5; c.lineJoin = 'miter'; c.stroke(); c.restore();
        };
        var circle = function (x, y, r, fill, stroke, w) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = w || 2; c.stroke(); } };
        var dot = function (p, col) { circle(p[0], p[1], 6, '#fff'); circle(p[0], p[1], 4.4, col); };
        var handle = function (x, y, g) { circle(x, y, 6 * (g || 1), '#fff', BLUE, 2); };
        var round = function (x, y, w, h, r, fill, stroke) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.stroke(); } };
        var outline = function (x0, y0, x1, y1, a) { c.save(); c.globalAlpha = a; c.strokeStyle = BLUE; c.lineWidth = 1.5; c.setLineDash([5, 4]); c.strokeRect(x0, y0, x1 - x0, y1 - y0); c.restore(); };
        var door = function (x, y, s) {
            c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = PAPER; c.lineWidth = 6; c.beginPath(); c.moveTo(-16, 0); c.lineTo(16, 0); c.stroke();
            c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-16, 0); c.lineTo(-16, -31); c.stroke(); c.lineWidth = 1.3; c.beginPath(); c.arc(-16, 0, 31, -Math.PI / 2, 0); c.stroke(); c.restore();
        };
        var sofa = function (x, y, a) {
            c.save(); c.globalAlpha = a == null ? 1 : a; c.lineWidth = 1.6; round(x - 28, y - 15, 56, 30, 6, '#8ab4f8', INK); c.lineWidth = 1.4; c.beginPath(); c.moveTo(x - 21, y - 6); c.lineTo(x + 21, y - 6); c.moveTo(x, y - 6); c.lineTo(x, y + 14); c.stroke(); c.restore();
        };
        var glyph = function (path, x, y, size, col) { if (!path) return; c.save(); c.translate(x - size / 2, y - size / 2); c.scale(size / 24, size / 24); c.strokeStyle = col; c.lineWidth = 2; c.lineCap = c.lineJoin = 'round'; c.stroke(path); c.restore(); };
        var square = function (x, y, fill, path, col) { round(x - 20, y - 16, 40, 34, 11, 'rgba(30,111,240,.16)'); round(x - 18, y - 15, 36, 30, 9, fill); glyph(path, x, y, 18, col); };
        var plate = function (text, x, y, s) { c.save(); c.translate(x, y); c.scale(s, s); c.font = '700 12px Inter, sans-serif'; var w = c.measureText(text).width; round(-w / 2 - 6, -9, w + 12, 18, 6, VIOLET); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, .5); c.restore(); };

        c.fillStyle = PAPER; c.fillRect(0, 0, SW, SH);
        c.strokeStyle = 'rgba(30,111,240,.08)'; c.lineWidth = .7; c.beginPath();
        for (var gx = 20; gx < SW; gx += 20) { c.moveTo(gx, 0); c.lineTo(gx, SH); } for (var gy = 20; gy < SH; gy += 20) { c.moveTo(0, gy); c.lineTo(SW, gy); } c.stroke();

        if (l.id === 'room') {
            if (t > .3) {
                var e = pointer(l, Math.min(t, .68)), box = [[78, 36], [e[0], 36], [e[0], e[1]], [78, e[1]]];
                if (t < .68) { c.fillStyle = TINT; c.fillRect(78, 36, e[0] - 78, e[1] - 36); outline(78, 36, e[0], e[1], 1); }
                else { poly(box, 'rgba(30,111,240,' + .18 * part(.68, .76) + ')'); }
            }
        } else if (l.id === 'wall') {
            var closed = part(.7, .78), done = CORNERS.filter(function (p, i) { return t > CORNER_TAPS[i]; });
            if (closed > 0) poly(CORNERS, 'rgba(30,111,240,' + .18 * closed + ')');
            else if (done.length) {
                c.strokeStyle = BLUE; c.lineWidth = 3; c.lineCap = c.lineJoin = 'round'; c.beginPath(); done.forEach(function (p, i) { c[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); c.stroke();
                var q = done[done.length - 1]; c.save(); c.globalAlpha = .5; c.lineWidth = 2; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(at[0], at[1]); c.stroke(); c.restore();
                done.forEach(function (p) { dot(p, BLUE); });
                if (done.length === 4) circle(done[0][0], done[0][1], 11, null, '#ffb300', 2.5);
            }
        } else if (l.id === 'door') {
            poly(CORNERS, TINT); var dr = part(.4, .5); if (dr > 0) { door(150, 139.6, dr); if (t < .62) outline(128, 104, 172, 145, dr); }
        } else if (l.id === 'furniture') {
            poly(CORNERS, TINT);
            var open = part(.12, .22) * (1 - part(.56, .64));
            if (open > 0) {
                c.save(); c.globalAlpha = open; c.translate(-70 * (1 - open), 0); c.lineWidth = 1; round(8, 18, 64, 124, 10, '#fff', 'rgba(30,111,240,.35)');
                round(16, 26, 48, 9, 4, '#e6eefb'); [[56, 96], [100, 134]].forEach(function (y, i) { round(14, y[0], 52, 38, 8, i === 0 && t > .28 ? 'rgba(30,111,240,.16)' : '#f4f8ff', i === 0 && t > .28 ? BLUE : '#d9e3f3'); });
                c.save(); c.translate(40, 75); c.scale(.62, .62); sofa(0, 0, open); c.restore(); circle(40, 119, 10, '#ffe0b2', INK, 1.4); c.restore();
            }
            if (t > .3) { var f = t < .54 ? at : [176, 84]; sofa(f[0], f[1], t < .54 ? .55 : 1); if (t > .54 && t < .78) outline(142, 63, 210, 105, part(.54, .6)); }
        } else if (l.id === 'edit') {
            poly(CORNERS, TINT); var s = t < .4 ? [122, 84] : pointer(l, Math.min(t, .7)); sofa(s[0], s[1]); if (t > .27) outline(s[0] - 34, s[1] - 21, s[0] + 34, s[1] + 21, part(.27, .32));
        } else if (l.id === 'stretch') {
            var w = t < .4 ? [244, 60] : pointer(l, Math.min(t, .7)); poly([[76, 60], w, [244, 144], [76, 144]], TINT);
            if (t > .28) { c.save(); c.globalAlpha = part(.28, .34); c.strokeStyle = BLUE; c.lineWidth = 6; c.beginPath(); c.moveTo(76, 60); c.lineTo(w[0], w[1]); c.stroke(); c.restore(); handle(76, 60); handle(w[0], w[1], 1 + .5 * (1 - part(.36, .44))); }
        } else if (l.id === 'dim') {
            poly([[84, 36], [236, 36], [236, 144], [84, 144]], TINT);
            if (t > .3) { var m = pointer(l, Math.min(t, .6)); c.save(); c.strokeStyle = VIOLET; c.lineWidth = 2; if (t < .6) c.setLineDash([5, 4]); c.beginPath(); c.moveTo(84, 118); c.lineTo(m[0], 118); c.stroke(); c.restore(); dot([84, 118], VIOLET); dot([m[0], 118], VIOLET); if (m[0] > 130) plate(((m[0] - 84) / 152 * 4.5).toFixed(1) + ' m', (84 + m[0]) / 2, 118, part(.36, .44)); }
        } else if (l.id === 'label') {
            poly(CORNERS, TINT); var typed = part(.36, .62);
            if (t > .28) {
                c.font = '700 15px Inter, sans-serif'; var word = 'Kitchen', n = STILL || !playing ? word.length : Math.round(word.length * typed), shown = word.slice(0, n), ww = c.measureText(word).width;
                c.lineWidth = 1; round(160 - ww / 2 - 8, 74, ww + 16, 25, 5, '#fff', 'rgba(30,111,240,.5)'); c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(shown, 160 - ww / 2, 87);
                if (n < word.length) { var cx = 160 - ww / 2 + c.measureText(shown).width + 1; c.strokeStyle = BLUE; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx, 78); c.lineTo(cx, 95); c.stroke(); }
            }
        } else if (l.id === 'move') {
            var z = .75 + .6 * part(.12, .4), pan = part(.6, .86);
            c.save(); c.translate(-80 * pan, -22 * pan); c.translate(160, 90); c.scale(z, z); c.translate(-160, -90); poly(CORNERS, TINT); sofa(120, 70); door(190, 139, 1); c.restore();
            if (playing && t < .46) {
                if (TOUCH) { var o = [SW - at[0], SH - 20 - at[1]]; ring(c, o, press(l, t)); circle(o[0], o[1], 7, 'rgba(34,50,74,.75)'); }
                else { // a mouse whose wheel turns
                    c.save(); c.globalAlpha = 1 - part(.42, .46); c.lineWidth = 2; round(278, 24, 28, 42, 14, '#fff', HAND); c.beginPath(); c.moveTo(292, 24); c.lineTo(292, 32); c.strokeStyle = HAND; c.stroke();
                    var turn = t > .12 && t < .4 ? (t * 40) % 1 : .3; round(289.5, 32 + 6 * (1 - turn), 5, 8, 2.5, BLUE); c.restore();
                }
            }
        } else if (l.id === 'save') {
            var up = part(.5, .72);
            if (up < 1) { c.save(); c.translate(-24, 0); poly(CORNERS, 'rgba(30,111,240,' + .12 * (1 - up) + ')', 1 - up); c.restore(); }
            if (up > 0) {
                var F = [[58, 104], [140, 66], [222, 104], [140, 146]], h = -46 * up;
                c.save(); c.globalAlpha = up; c.fillStyle = 'rgba(30,111,240,.2)'; c.beginPath(); F.forEach(function (p, i) { c[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); c.fill(); c.restore();
                [[0, 1, '#e9e3d8'], [1, 2, '#dad2c4'], [3, 2, 'rgba(201,191,174,.55)'], [0, 3, 'rgba(243,238,228,.55)']].forEach(function (x) { var a = F[x[0]], b = F[x[1]]; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(b[0], b[1] + h); c.lineTo(a[0], a[1] + h); c.closePath(); c.fillStyle = x[2]; c.fill(); c.strokeStyle = 'rgba(31,58,95,.55)'; c.lineWidth = 1.3; c.stroke(); });
            }
            square(288, 30, t > .17 ? '#17a34a' : BLUE, t > .17 ? CHECK : icons.save, '#fff'); square(288, 92, t > .47 ? BLUE : '#5b5b5b', icons.cube, '#fff');
        }
        if (l.tool) square(160, 178, t > TAP ? BLUE : '#fff', icons[l.tool], t > TAP ? '#fff' : BLUE);
        if (playing) {
            var pr = Math.max(0, press(l, t)); ring(c, at, pr);
            c.save(); c.translate(at[0], at[1]); var k = 1 - .08 * pr; c.scale(k, k); c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(TOUCH ? FINGER : ARROW); c.fillStyle = HAND; c.fill(TOUCH ? FINGER : ARROW); c.restore();
        }
    }
    function ring(c, p, pr) {
        if (pr <= 0) return;
        c.save(); c.globalAlpha = pr; c.beginPath(); c.arc(p[0], p[1], 10 + 8 * pr, 0, Math.PI * 2); c.fillStyle = 'rgba(30,111,240,.28)'; c.fill(); c.strokeStyle = 'rgba(30,111,240,.7)'; c.lineWidth = 1.6; c.stroke(); c.restore();
    }

    // ---------------------------------------------------------------- the sheet
    var TIP_ICONS = { wall: '<path d="M3 20V8h6v6h6V4h6v16Z"/>', cursor: '<path d="M4 3l7 17 2-7 7-2Z"/>', keys: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>' };
    function tipIcon(n) { return TIP_ICONS[n] ? '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TIP_ICONS[n] + '</svg>' : FPUI.icon(n); }
    function open(o) {
        var at = Math.max(0, LESSONS.findIndex(function (l) { return l.tool === (o.tool === 'window' ? 'door' : o.tool); })), step = function () {};
        if (o.tool === 'select') at = o.empty ? 0 : at;                    // nothing drawn yet: start at the beginning
        return FPUI.show({
            title: 'Help & Tutorial', sub: ' ', icon: 'school', sheet: true,
            head: '<div class="tabs glass-tabs help-tabs" role="tablist"><button type="button" role="tab" class="is-active" aria-selected="true" data-tab-to="0">Tutorial</button><button type="button" role="tab" aria-selected="false" data-tab-to="1">Tips</button></div>',
            body: '<div data-pane="0"><canvas class="lesson" aria-hidden="true"></canvas><div aria-live="polite"><h3 class="lesson-title"></h3><p class="lesson-text"></p></div><div class="lesson-dots">' +
                LESSONS.map(function (l, i) { return '<button type="button" data-lesson="' + i + '" aria-label="Lesson ' + (i + 1) + ': ' + FP.esc(l.title) + '"></button>'; }).join('') + '</div></div>' +
                '<div data-pane="1" hidden>' + TIPS.map(function (g) {
                    return '<h3 class="tips-title">' + FP.esc(g[0]) + '</h3>' + g[1].map(function (s) { return '<div class="tip-card"><strong><span>' + tipIcon(s[0]) + '</span>' + FP.esc(s[1]) + '</strong><ul>' + s[2].map(function (x) { return '<li>' + FP.esc(x) + '</li>'; }).join('') + '</ul></div>'; }).join('');
                }).join('') + '</div>',
            buttons: [{ id: 'try', text: 'Try it' }, { id: 'next', text: 'Next', kind: 'main' }],
            hold: function (a) { if (a !== 'next' || at === LESSONS.length - 1) return false; step(at + 1); return true; },
            setup: function (d) {
                var cv = d.querySelector('canvas'), c = cv.getContext('2d'), sub = d.querySelector('.bd-bar small'), tab = 0, shown = 0, last = 0;
                var icons = { save: toolIcon('[data-cmd=save] .icon'), cube: toolIcon('[data-cmd=view3d] .icon') };
                LESSONS.forEach(function (l) { if (l.tool) icons[l.tool] = toolIcon('[data-tool=' + l.tool + '] .icon'); });
                FPUI.glass(d.querySelector('.glass-tabs'));
                var draw = function (t, playing) {
                    var w = cv.clientWidth, dpr = Math.min(window.devicePixelRatio || 1, 2); if (!w) return;
                    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(w * dpr * SH / SW); }
                    c.setTransform(cv.width / SW, 0, 0, cv.width / SW, 0, 0); scene(c, LESSONS[at], t, icons, playing);
                };
                step = function (i) {
                    at = Math.max(0, Math.min(LESSONS.length - 1, i)); shown = 0;
                    d.querySelector('.lesson-title').textContent = LESSONS[at].title; d.querySelector('.lesson-text').textContent = LESSONS[at].text;
                    d.querySelectorAll('[data-lesson]').forEach(function (b, k) { if (k === at) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
                    d.querySelector('[data-answer=try]').hidden = !LESSONS[at].tool; d.querySelector('[data-answer=next]').textContent = at === LESSONS.length - 1 ? 'Done' : 'Next';
                    head(); draw(STILL ? .92 : 0, !STILL);
                };
                var head = function () { sub.textContent = tab ? 'Learn how to use the editor' : 'Step ' + (at + 1) + ' of ' + LESSONS.length; };
                d.addEventListener('click', function (ev) {
                    var b = ev.target.closest('[data-lesson]'), tb = ev.target.closest('[data-tab-to]');
                    if (b) step(+b.getAttribute('data-lesson'));
                    if (tb) {
                        tab = +tb.getAttribute('data-tab-to');
                        d.querySelectorAll('[data-tab-to]').forEach(function (x, k) { x.classList.toggle('is-active', k === tab); x.setAttribute('aria-selected', String(k === tab)); });
                        d.querySelectorAll('[data-pane]').forEach(function (x, k) { x.hidden = k !== tab; }); d.querySelector('.bd-foot').hidden = tab === 1; d.querySelector('.bd-body').scrollTop = 0; head(); if (!tab) step(at);
                    }
                });
                d.addEventListener('keydown', function (ev) { if (tab) return; if (ev.key === 'ArrowRight') step(at + 1); if (ev.key === 'ArrowLeft') step(at - 1); });
                // Swipe between lessons
                var x0 = null;
                cv.addEventListener('pointerdown', function (ev) { x0 = ev.clientX; }); d.addEventListener('pointerup', function (ev) { if (x0 !== null && Math.abs(ev.clientX - x0) > 40) step(at + (ev.clientX < x0 ? 1 : -1)); x0 = null; });
                step(at); d.querySelector('[data-answer=next]').focus();
                if (STILL) { window.addEventListener('resize', function r() { if (!d.isConnected) window.removeEventListener('resize', r); else draw(.92, false); }); return; }
                // About 30 pictures a second; rests while touching or scrolling and in a hidden tab.
                requestAnimationFrame(function frame(now) {
                    if (!d.isConnected) return;
                    requestAnimationFrame(frame);
                    if (now - last < 30) return;
                    var gap = Math.min(now - last, 100); last = now;
                    if (tab || document.documentElement.classList.contains('bp-rest')) return;
                    shown += gap; draw(shown % LOOP_MS / LOOP_MS, true);
                });
            }
        }).then(function (a) { if (a === 'try' && LESSONS[at].tool) o.onTry(LESSONS[at].tool); });
    }
    window.FPHelp = { open: open, lessons: LESSONS, scene: scene };   // the last two for automated checks
})();
