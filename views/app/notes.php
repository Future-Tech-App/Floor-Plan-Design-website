<?php
$pageTitle = 'Notes & Documentation';
$headLead = 'Saved to your account, on every computer you sign in to.';
$headActions = '<button class="ph-btn" type="button" id="note-new">' . icon('plus') . ' New Note</button>';
require ROOT_DIR . '/views/app/_head.php';
?>
<div class="page-body">
    <div class="a-container">
        <div class="chips" id="note-cats" role="toolbar" aria-label="Filter notes" style="margin-bottom:14px"></div>
        <div class="notes-layout">
            <aside>
                <label class="field" style="display:block;margin-bottom:10px"><span class="visually-hidden">Search notes</span><input type="search" id="note-search" placeholder="Search notes"></label>
                <div id="note-list"></div>
                <div class="bp-empty" id="note-empty" hidden><span><?= icon('note') ?></span><strong>No notes yet</strong><p>Press New Note to create one.</p></div>
                <p id="note-none" class="muted" hidden>No notes match.</p>
            </aside>
            <form class="panel" id="note-form" autocomplete="off">
                <label class="field" style="display:block;margin-bottom:12px"><span class="flabel">Title</span><input name="title" maxlength="120" placeholder="Untitled"></label>
                <span class="flabel" id="cat-label" style="display:block;font:600 13px var(--sans);color:#344054;margin-bottom:7px">Category</span>
                <div class="chips" id="note-cat" role="group" aria-labelledby="cat-label" style="margin-bottom:12px"></div>
                <label class="field" style="display:block"><span class="flabel">Note</span><textarea name="content" rows="11" placeholder="Write your note…"></textarea></label>
                <div class="form-actions" style="margin-top:14px">
                    <button class="btn" type="submit">Save</button>
                    <button class="btn btn-danger" type="button" id="note-delete" hidden>Delete</button>
                    <span class="kicker" id="note-saved" role="status" hidden style="align-self:center">Saved</span>
                </div>
            </form>
        </div>
    </div>
</div>
<script>
document.addEventListener('DOMContentLoaded', function () {
    var KEY = 'floor_plan_notes';
    // The Android app's categories; notes without one are General.
    var CATS = [
        { id: 'PROJECT', name: 'Project Notes', color: '#2f7df6', icon: '<path d="M3 20 12 4l9 16"/><path d="M6.5 14h11"/>' },
        { id: 'MATERIALS', name: 'Materials', color: '#d9780f', icon: '<path d="M21 8 12 3 3 8v8l9 5 9-5Z"/><path d="m3 8 9 5 9-5M12 13v8"/>' },
        { id: 'GENERAL', name: 'General', color: '#1b8f84', icon: '<path d="M4 6h16M4 12h16M4 18h10"/>' }
    ];
    var catOf = function (n) { var k = String(n.category || '').toUpperCase(); return CATS.find(function (c) { return k.indexOf(c.id) === 0; }) || CATS[2]; };
    var catName = function (id) { return id.charAt(0) + id.slice(1).toLowerCase(); };   // as the apps send it
    var load = function () { try { var l = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
    var store = function (n) {
        try { localStorage.setItem(KEY, JSON.stringify(n)); } catch (e) { alert('Could not save the note.'); return; }
        if (window.FPSync) FPSync.pushNotes();   // back up to the server
    };
    var notes = load(), editing = null, filter = '', category = 'GENERAL';
    var $ = function (id) { return document.getElementById(id); };
    var list = $('note-list'), form = $('note-form'), del = $('note-delete'), search = $('note-search');
    function renderCats() {
        $('note-cats').innerHTML = [{ id: '', name: 'All' }].concat(CATS).map(function (c) {
            var n = c.id ? notes.filter(function (x) { return catOf(x) === c; }).length : notes.length;
            return '<button type="button" class="chip" data-filter-cat="' + c.id + '" aria-pressed="' + (filter === c.id) + '">' + c.name + '<em>' + n + '</em></button>';
        }).join('');
        $('note-cat').innerHTML = CATS.map(function (c) { return '<button type="button" class="chip" data-set-cat="' + c.id + '" aria-pressed="' + (category === c.id) + '">' + c.name + '</button>'; }).join('');
    }
    function render() {
        var q = search.value.trim().toLowerCase();
        var shown = notes.filter(function (n) { return (!filter || catOf(n).id === filter) && (!q || (n.title + ' ' + n.content).toLowerCase().indexOf(q) !== -1); })
            .sort(function (a, b) { return (b.updatedAt || '').localeCompare(a.updatedAt || ''); });
        list.innerHTML = shown.map(function (n) {
            var c = catOf(n);
            return '<button type="button" class="note-item' + (n.id === editing ? ' is-active' : '') + '" data-id="' + FP.esc(n.id) + '" style="--c:' + c.color + '">' +
                '<span class="note-ic"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + c.icon + '</svg></span>' +
                '<span class="note-b"><strong>' + FP.esc(n.title || 'Untitled') + '</strong>' + (n.content ? '<p>' + FP.esc(n.content.slice(0, 160)) + '</p>' : '') +
                '<small><b>' + c.name + '</b>' + FP.esc(FP.relTime(n.updatedAt)) + '</small></span></button>';
        }).join('');
        $('note-empty').hidden = notes.length > 0;
        $('note-none').hidden = !notes.length || shown.length > 0;
        renderCats();
    }
    function open(n) {
        editing = n ? n.id : null; category = n ? catOf(n).id : (filter || 'GENERAL');
        form.title.value = n ? n.title : ''; form.content.value = n ? n.content : '';
        del.hidden = !n; render(); form.title.focus();
        if (window.matchMedia('(max-width: 860px)').matches) form.scrollIntoView({ block: 'start' });
    }
    list.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-id]'); if (!b) return;
        open(notes.find(function (n) { return n.id === b.getAttribute('data-id'); }));
    });
    $('note-cats').addEventListener('click', function (ev) { var b = ev.target.closest('[data-filter-cat]'); if (b) { filter = b.getAttribute('data-filter-cat'); render(); } });
    $('note-cat').addEventListener('click', function (ev) { var b = ev.target.closest('[data-set-cat]'); if (b) { category = b.getAttribute('data-set-cat'); renderCats(); } });
    $('note-new').addEventListener('click', function () { open(null); });
    search.addEventListener('input', render);
    form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (!FPAuth.user()) { FPAuth.require(function () { form.requestSubmit(); }, 'Sign in to save your notes to your account.'); return; }
        var title = form.title.value.trim(), content = form.content.value.trim();
        if (!title && !content) { form.title.focus(); return; }
        var now = new Date().toISOString();
        var n = notes.find(function (x) { return x.id === editing; });
        if (n) { n.title = title || 'Untitled'; n.content = content; n.category = catName(category); n.updatedAt = now; }
        else { n = { id: 'note_' + Date.now(), title: title || 'Untitled', content: content, category: catName(category), createdAt: now, updatedAt: now }; notes.push(n); editing = n.id; }
        store(notes); del.hidden = false; render();
        var s = $('note-saved'); s.hidden = false; setTimeout(function () { s.hidden = true; }, 1800);
    });
    del.addEventListener('click', function () {
        if (!FPAuth.user()) { FPAuth.open('Sign in to manage your notes.'); return; }
        if (!editing) return;
        FPUI.confirmDelete('Delete this note?', 'This can’t be undone.').then(function (ok) {
            if (!ok) return;
            notes = notes.filter(function (n) { return n.id !== editing; }); store(notes); open(null);
        });
    });
    // Notes downloaded from the account (another browser) after signing in.
    document.addEventListener('fpd:plans-changed', function () { notes = load(); render(); });
    render();
});
</script>
