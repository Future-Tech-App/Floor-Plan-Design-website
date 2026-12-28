/* One calculator page: results while typing, and the history kept in this browser
 * (Android: CalcHistoryStore.kt, CalcAutosave.kt, CalcHistorySheet.kt).
 * Only the inputs are stored; results are worked out again by /api/v1/calc.php when shown. */
// This script sits inside the page, before the shared ones, so it waits for them.
document.addEventListener('DOMContentLoaded', function () {
    'use strict';
    var form = document.getElementById('calc-form'), out = document.getElementById('results-body');
    if (!form || !out || !window.FPUI) return;
    var KEY = 'fpd_calc_history', MAX = 30, REST_MS = 1500, SAME_MS = 10000;
    var calc = form.getAttribute('data-calc'), title = form.getAttribute('data-title');

    // ---------------------------------------------------------------- choices that show other fields
    function current(name) {
        var el = form.querySelector('[name="' + name + '"]:checked') || form.querySelector('select[name="' + name + '"]');
        return el ? el.value : null;
    }
    function updateFields() {
        form.querySelectorAll('[data-show-if]').forEach(function (f) {
            var rule = JSON.parse(f.getAttribute('data-show-if')), ok = Object.keys(rule).every(function (k) { return [].concat(rule[k]).map(String).indexOf(current(k)) >= 0; });
            f.hidden = !ok;
            f.querySelectorAll('input,select').forEach(function (i) { i.disabled = !ok; });
        });
        form.querySelectorAll('[data-unit-from]').forEach(function (u) {
            var n = u.getAttribute('data-unit-from'), src = form.querySelector('[name="' + n + '"]:checked') || form.querySelector('select[name="' + n + '"]');
            if (src) u.textContent = ' (' + (src.tagName === 'SELECT' ? src.options[src.selectedIndex].text : src.nextElementSibling.textContent) + ')';
        });
    }
    function values() {
        var v = {};
        new FormData(form).forEach(function (x, k) { if (k !== 'calc') v[k] = String(x).trim(); });
        return v;
    }
    function same(a, b) { var s = function (o) { return JSON.stringify(Object.keys(o).sort().map(function (k) { return [k, o[k]]; })); }; return s(a) === s(b); }

    // ---------------------------------------------------------------- history
    function all() { try { var l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
    function write(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) { /* private window or full: no history */ } }
    function mine() { return all().filter(function (e) { return e && e.calc === calc && e.values; }); }
    function save(v, replacing) {
        var entry = { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), calc: calc, values: v, at: new Date().toISOString() }, kept = 0;
        write([entry].concat(all().filter(function (e) {
            if (!e || !e.values || e.id === replacing || (e.calc === calc && same(e.values, v))) return false;
            return e.calc !== calc || ++kept < MAX;
        })));
        return entry.id;
    }
    // What is already on show is not a new calculation.
    var known = values(), lastId = null, lastAt = 0, finished = null;
    function autosave() {
        var v = values();
        if (!finished || !same(finished, v) || same(v, known)) return;
        var now = Date.now();
        lastId = save(v, now - lastAt < SAME_MS ? lastId : null); lastAt = now; known = v;
    }

    // ---------------------------------------------------------------- results
    function ask(entries) {
        return fetch(form.getAttribute('data-api'), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ calc: calc, entries: entries }) })
            .then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { return d && d.ok ? d.results : null; }).catch(function () { return null; });
    }
    var turn = 0, askTimer, restTimer;
    function refresh() {
        var v = values(), mineTurn = ++turn;
        return ask([v]).then(function (res) {
            if (mineTurn !== turn || !res) return;                    // newer typing, or offline: Calculate still works
            var r = res[0];
            finished = r.ok && r.rows.some(function (x) { return /[1-9]/.test(x.value); }) ? v : null;
            form.querySelectorAll('.field-error').forEach(function (e) { e.remove(); });
            out.innerHTML = r.ok
                ? '<dl class="result-rows">' + r.rows.map(function (x) { return '<div><dt>' + FP.esc(x.label) + '</dt><dd>' + FP.esc(x.value) + (x.unit ? '<small>' + FP.esc(x.unit) + '</small>' : '') + '</dd></div>'; }).join('') + '</dl>' +
                  (r.note ? '<p class="result-note">' + FP.esc(r.note) + '</p>' : '')
                : '<p>Fill in the numbers to see the estimate.</p>';
            document.getElementById('calc-print').hidden = !r.ok;
        });
    }
    function typed() {
        updateFields();
        clearTimeout(askTimer); clearTimeout(restTimer);
        askTimer = setTimeout(refresh, 250);
        restTimer = setTimeout(autosave, REST_MS);
    }
    form.addEventListener('input', typed);
    form.addEventListener('change', typed);
    form.addEventListener('submit', function (e) {
        // An unfinished form goes to the server, which marks the fields.
        if (!finished || !same(finished, values())) return;
        e.preventDefault(); autosave();
        if (window.matchMedia('(max-width: 900px)').matches) document.getElementById('results').scrollIntoView({ block: 'start' });
    });
    window.addEventListener('pagehide', autosave);
    updateFields(); known = values();
    if (form.hasAttribute('data-submitted')) known = {};              // came here by pressing Calculate
    if (!form.querySelector('.field-error')) refresh().then(function () { if (form.hasAttribute('data-submitted')) autosave(); });

    function fill(v) {
        Object.keys(v).forEach(function (k) {
            form.querySelectorAll('[name="' + CSS.escape(k) + '"]').forEach(function (el) { if (el.type === 'radio') el.checked = el.value === v[k]; else el.value = v[k]; });
        });
        updateFields(); known = values(); lastId = null; clearTimeout(restTimer); refresh();
    }

    // ---------------------------------------------------------------- the history sheet
    document.getElementById('calc-history').addEventListener('click', function () {
        autosave();
        FPUI.show({
            title: 'History', sub: title, icon: 'clock', sheet: true, body: '<div data-list><p>Loading…</p></div>',
            buttons: mine().length ? [{ id: 'clear', text: 'Clear all', kind: 'soft-red' }] : [],
            setup: function (d, finish) {
                var box = d.querySelector('[data-list]'), entries = mine(), results = null;
                var draw = function () {
                    if (!entries.length) {
                        box.innerHTML = '<div class="bp-empty"><span>' + FPUI.icon('clock') + '</span><p>Your results are saved here automatically.</p></div>';
                        var foot = d.querySelector('.bd-foot'); if (foot) foot.remove();
                        return;
                    }
                    box.innerHTML = '<ul class="hist">' + entries.map(function (e) {
                        var r = results && results[e.id];
                        return '<li><button type="button" class="hist-pick" data-pick="' + FP.esc(e.id) + '">' +
                            (r ? r.rows.slice(0, 3).map(function (x) { return '<span>' + FP.esc(x.label) + '<b>' + FP.esc(x.value + ' ' + x.unit) + '</b></span>'; }).join('') : '') +
                            '<small>' + FP.esc(r ? r.typed : Object.keys(e.values).map(function (k) { return e.values[k]; }).filter(Boolean).join(' · ')) + '</small><small>' + FP.esc(FP.relTime(e.at)) + '</small></button>' +
                            '<button type="button" class="hist-del" data-del="' + FP.esc(e.id) + '" aria-label="Delete this result">' + FPUI.icon('trash') + '</button></li>';
                    }).join('') + '</ul>';
                };
                draw();
                if (entries.length) ask(entries.map(function (e) { return e.values; })).then(function (res) {
                    if (!res) return;
                    results = {}; res.forEach(function (r, i) { results[entriesAtStart[i].id] = r; }); draw();
                });
                var entriesAtStart = entries.slice();
                box.addEventListener('click', function (ev) {
                    var del = ev.target.closest('[data-del]'), pick = ev.target.closest('[data-pick]');
                    if (del) {
                        var id = del.getAttribute('data-del');
                        write(all().filter(function (e) { return e.id !== id; })); if (id === lastId) lastId = null;
                        entries = entries.filter(function (e) { return e.id !== id; }); draw();
                        (box.querySelector('[data-pick]') || d.querySelector('.bd-x')).focus();
                    } else if (pick) {
                        var hit = entries.filter(function (e) { return e.id === pick.getAttribute('data-pick'); })[0];
                        finish(null); if (hit) fill(hit.values);
                    }
                });
            }
        }).then(function (a) { if (a === 'clear') { write(all().filter(function (e) { return e.calc !== calc; })); lastId = null; } });
    });
});
