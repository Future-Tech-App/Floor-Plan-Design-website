/* Floor Plan Designer web app — shared browser code.
 * Saving needs an account (Sign in with Google, FPAuth below). Plans and notes are kept in this
 * browser's localStorage and saved to the user's account on the server (/api/v1/plans.php,
 * /api/v1/notes.php), so they appear in every browser the user signs in to, and in
 * Admin → Saved Plans / User Notes with the user's email. Signing out removes them from the
 * browser; they stay in the account. */
(function () {
    'use strict';

    // ---------------------------------------------------------------- storage
    var LIST_KEY = 'fpd_plans';
    var PLAN_PREFIX = 'fpd_plan_';

    function read(key, fallback) {
        try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
    }
    function write(key, value) {
        for (;;) {
            try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { if (!dropHistory()) break; }
        }
        alert('Could not save: your browser storage is full or blocked.'); return false;
    }
    // Storage is full: earlier versions make room for the plans themselves.
    function dropHistory() {
        try { var k = Object.keys(localStorage).find(function (x) { return x.indexOf('fpd_history_') === 0; }); if (k) localStorage.removeItem(k); return !!k; } catch (e) { return false; }
    }

    // Make a plan object safe to draw: every list an array, and only entries with the numbers
    // the editor needs (a bad import or old data must never break the editor for good).
    function num(v) { return typeof v === 'number' && isFinite(v); }
    // Android's 22 floor pictures (public/assets/app/floors): number → its average colour, for small previews.
    var FLOORS = {27: '#578f00', 28: '#8bcc02', 29: '#056405', 30: '#489b21', 31: '#905b30', 32: '#a46736', 33: '#c2a084', 34: '#bf9b77', 35: '#82aad5', 36: '#cdb8b6', 37: '#f2c193', 38: '#7ec1da', 39: '#65a7d3', 40: '#a7371b', 41: '#e2e2e2', 42: '#e4e4e4', 43: '#e5e5e5', 44: '#e2e2e2', 45: '#e4e4e4', 46: '#e5e5e5', 47: '#a3a3a3', 48: '#c78a3c'};
    window.FPFloors = FLOORS;
    function normalizePlan(p) {
        p = p && typeof p === 'object' ? p : {};
        var arr = function (v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; };
        var out = Object.assign({}, p, { version: p.version || 1, name: typeof p.name === 'string' && p.name ? p.name : 'Untitled plan' });
        out.walls = arr(p.walls).filter(function (w) { return num(w.x1) && num(w.y1) && num(w.x2) && num(w.y2); });
        var wallIds = {}; out.walls.forEach(function (w) { wallIds[w.id] = 1; });
        out.rooms = arr(p.rooms).filter(function (r) { return Array.isArray(r.pts) && r.pts.length >= 3 && r.pts.every(function (q) { return q && num(q.x) && num(q.y); }); });
        out.rooms.forEach(function (r) { if (!FLOORS[r.pic]) delete r.pic; });
        if (!FLOORS[out.floorPic]) delete out.floorPic;
        out.openings = arr(p.openings).filter(function (o) { return wallIds[o.wall] && num(o.t) && num(o.w); });
        out.items = arr(p.items).filter(function (i) { return num(i.x) && num(i.y) && num(i.w) && num(i.h); });
        out.labels = arr(p.labels).filter(function (l) { return num(l.x) && num(l.y) && typeof l.text === 'string'; });
        out.sketches = arr(p.sketches).filter(function (s) { return Array.isArray(s.pts) && s.pts.length >= 2 && s.pts.every(function (q) { return q && num(q.x) && num(q.y); }); });
        out.dims = arr(p.dims).filter(function (d) { return num(d.x1) && num(d.y1) && num(d.x2) && num(d.y2); });
        return out;
    }

    // Version history, as in the Android app: the plan as it was before a save, at most one every five
    // minutes and 20 in all. Kept in this browser only, and only while there is room.
    var HISTORY_PREFIX = 'fpd_history_', GAP = 5 * 60 * 1000, KEEP = 20;
    function keepVersion(before, after) {
        if (!before || !before.modifiedAt) return;
        var list = read(HISTORY_PREFIX + before.id, []), at = Date.parse(before.modifiedAt); if (!Array.isArray(list)) list = [];
        var bare = function (p) { return JSON.stringify(Object.assign({}, p, { modifiedAt: 0 })); };
        if (!at || (list[0] && at - list[0].at < GAP) || bare(before) === bare(after)) return;
        list.unshift({ at: at, plan: before }); list = list.slice(0, KEEP);
        while (list.length) { try { localStorage.setItem(HISTORY_PREFIX + before.id, JSON.stringify(list)); return; } catch (e) { list.pop(); } }
    }

    var FPStore = {
        normalize: normalizePlan,
        /** Earlier versions of a plan: [{ at: ms, plan }], newest first. */
        versions: function (id) { var l = id ? read(HISTORY_PREFIX + id, []) : []; return Array.isArray(l) ? l : []; },
        list: function () {
            var l = read(LIST_KEY, []);
            return Array.isArray(l) ? l.sort(function (a, b) { return (b.modifiedAt || '').localeCompare(a.modifiedAt || ''); }) : [];
        },
        get: function (id) { return read(PLAN_PREFIX + id, null); },
        save: function (plan) {
            if (!FPAuth.user()) { FPAuth.open('Sign in to save your plans to your account.'); return null; }
            var now = new Date().toISOString();
            plan.id = plan.id || ('plan_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7));
            plan.createdAt = plan.createdAt || now;
            keepVersion(FPStore.get(plan.id), plan);
            plan.modifiedAt = now;
            if (!write(PLAN_PREFIX + plan.id, plan)) return null;
            var l = FPStore.list().filter(function (p) { return p.id !== plan.id; });
            l.push({ id: plan.id, name: plan.name, createdAt: plan.createdAt, modifiedAt: plan.modifiedAt });
            write(LIST_KEY, l);
            FPSync.push(plan);
            return plan;
        },
        remove: function (id) {
            FPSync.remove(id);
            try { localStorage.removeItem(PLAN_PREFIX + id); localStorage.removeItem(HISTORY_PREFIX + id); } catch (e) { /* ignore */ }
            write(LIST_KEY, FPStore.list().filter(function (p) { return p.id !== id; }));
        },
        // Store a plan downloaded from the account (keeps its own dates; no upload).
        putLocal: function (plan) {
            if (!plan || !plan.id || !write(PLAN_PREFIX + plan.id, plan)) return;
            var l = FPStore.list().filter(function (p) { return p.id !== plan.id; });
            l.push({ id: plan.id, name: plan.name, createdAt: plan.createdAt, modifiedAt: plan.modifiedAt });
            write(LIST_KEY, l);
        },
        // Remove every plan and note from this browser (after signing out; the account keeps them).
        clearLocal: function () {
            FPStore.list().forEach(function (p) { try { localStorage.removeItem(PLAN_PREFIX + p.id); localStorage.removeItem(HISTORY_PREFIX + p.id); } catch (e) { /* ignore */ } });
            ['fpd_plans', 'fpd_synced', 'floor_plan_notes', 'fpd_notes_synced', 'fpd_draft', 'fpd_deleted'].forEach(function (k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { /* ignore */ } });
        },
        rename: function (id, name) {
            var p = FPStore.get(id); if (!p) return;
            p.name = name; FPStore.save(p);
        },
        duplicate: function (id) {
            var p = FPStore.get(id); if (!p) return null;
            var copy = JSON.parse(JSON.stringify(p));
            delete copy.id; delete copy.createdAt;
            copy.name = 'Copy of ' + p.name;
            return FPStore.save(copy);
        },
        download: function (id) {
            var p = FPStore.get(id); if (!p) return;
            FP.downloadBlob(new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }), (p.name || 'floor-plan').replace(/[^\w\- ]+/g, '_') + '.json');
        },
        importFile: function (file, done) {
            var r = new FileReader();
            r.onload = function () {
                try {
                    var p = JSON.parse(r.result);
                    if (!p || !Array.isArray(p.walls)) throw new Error('not a plan');
                    delete p.id; delete p.createdAt;
                    p.name = p.name || file.name.replace(/\.json$/i, '');
                    done(FPStore.save(normalizePlan(p)));
                } catch (e) { alert('This file is not a Floor Plan Designer web plan (.json).'); }
            };
            r.readAsText(file);
        }
    };

    // ---------------------------------------------------------------- helpers
    var FP = {
        url: function (path) { return (document.documentElement.getAttribute('data-base') || '') + path; },
        esc: function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); },
        relTime: function (iso) {
            var t = new Date(iso).getTime(); if (!t) return '';
            var m = Math.round((Date.now() - t) / 60000);
            if (m < 1) return 'Just now';
            if (m < 60) return m + ' min ago';
            if (m < 1440) return Math.round(m / 60) + ' h ago';
            if (m < 10080) return Math.round(m / 1440) + ' d ago';
            return new Date(t).toLocaleDateString();
        },
        downloadBlob: function (blob, name) {
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob); a.download = name;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        },
        settings: function () {
            return Object.assign({ units: 'metric', grid: true, snap: true, dimensions: true, wallThickness: 15 }, read('fpd_settings', {}));
        },
        saveSettings: function (s) { write('fpd_settings', s); }
    };
    // ---------------------------------------------------------------- server backup
    // Plans and notes go to the signed-in user's account. Each browser also sends a random
    // 128-bit id (kept only in this browser), which the server uses for rate limits.
    var FPSync = (function () {
        var timers = {}, pending = {}, SYNC_KEY = 'fpd_synced';
        function clientId() {
            var id = read('fpd_client', '');
            if (!/^[a-f0-9]{32}$/.test(id)) {
                var b = new Uint8Array(16); (window.crypto || window.msCrypto).getRandomValues(b);
                id = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
                try { localStorage.setItem('fpd_client', JSON.stringify(id)); } catch (e) { /* ignore */ }
            }
            return id;
        }
        function synced() { return read(SYNC_KEY, {}); }
        function mark(id, stamp) {
            var s = synced();
            if (stamp) s[id] = stamp; else delete s[id];
            try { localStorage.setItem(SYNC_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
        }
        function send(body, keepalive) {
            if (!window.fetch || !FPAuth.user()) return Promise.resolve(false);
            return fetch(FP.url(body.notes ? '/api/v1/notes.php' : '/api/v1/plans.php'), {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
                body: JSON.stringify(body), keepalive: !!keepalive && JSON.stringify(body).length < 60000
            }).then(function (r) {
                // 409: the account already holds the most plans it can (PlanStore::MAX_PER_OWNER).
                if (body.plan && r.status === 409 && !full) { full = true; document.dispatchEvent(new CustomEvent('fpd:synced')); }
                if ((body.plan && r.ok) || (body.delete && r.ok)) full = false;
                return r.ok;
            }).catch(function () { return false; });
        }
        var full = false;
        var DELETED_KEY = 'fpd_deleted';
        function sendDelete(id) {
            return send({ client: clientId(), source: 'web', delete: id }, true).then(function (ok) {
                if (ok) { var gone = read(DELETED_KEY, {}); delete gone[id]; try { localStorage.setItem(DELETED_KEY, JSON.stringify(gone)); } catch (e) { /* ignore */ } }
                return ok;
            });
        }
        var NOTES_KEY = 'floor_plan_notes', NOTES_SYNC_KEY = 'fpd_notes_synced', notesTimer = null;
        function notesHash(list) {
            var str = JSON.stringify(list || []), h = 0;
            for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
            return str.length + ':' + h;
        }
        function uploadNotes(keepalive) {
            var notes = read(NOTES_KEY, []);
            if (!Array.isArray(notes)) return Promise.resolve(false);
            var stamp = notesHash(notes);
            return send({ client: clientId(), source: 'web', notes: notes }, keepalive).then(function (ok) {
                if (ok) { try { localStorage.setItem(NOTES_SYNC_KEY, JSON.stringify(stamp)); } catch (e) { /* ignore */ } }
                return ok;
            }, function () { return false; });
        }
        function upload(id, keepalive) {
            delete pending[id]; clearTimeout(timers[id]);
            var plan = FPStore.get(id); if (!plan) return Promise.resolve(false);
            var stamp = plan.modifiedAt || '';
            return send({ client: clientId(), source: 'web', plan: plan }, keepalive).then(function (ok) {
                if (ok) mark(id, stamp);
                document.dispatchEvent(new CustomEvent('fpd:synced'));
                return ok;
            });
        }
        return {
            push: function (plan) {
                if (!plan || !plan.id) return;
                pending[plan.id] = true; clearTimeout(timers[plan.id]);
                timers[plan.id] = setTimeout(function () { upload(plan.id); }, 1500);
            },
            // Deleted plans are remembered until the server confirms, so a failed delete is
            // retried and pull() never downloads the plan again.
            remove: function (id) {
                delete pending[id]; clearTimeout(timers[id]); mark(id, null);
                var gone = read(DELETED_KEY, {}); gone[id] = 1; write(DELETED_KEY, gone);
                sendDelete(id);
            },
            flush: function () {
                Object.keys(pending).forEach(function (id) { upload(id, true); });
                if (notesTimer) { clearTimeout(notesTimer); notesTimer = null; uploadNotes(true); }
            },
            // Notes: the whole list is sent and replaces this browser's notes on the server.
            pushNotes: function () {
                clearTimeout(notesTimer);
                notesTimer = setTimeout(function () { notesTimer = null; uploadNotes(false); }, 1000);
            },
            isFull: function () { return full; },
            // How many local plans are backed up with their latest changes.
            status: function () {
                var s = synced(), list = FPStore.list();
                return { total: list.length, synced: list.filter(function (m) { return s[m.id] === m.modifiedAt; }).length };
            },
            // Upload every plan now, one after another. Resolves with the number that failed.
            syncAll: function () {
                var ids = FPStore.list().map(function (m) { return m.id; }), failed = 0;
                return ids.reduce(function (p, id) {
                    return p.then(function () { return upload(id); }).then(function (ok) { if (!ok) failed++; });
                }, Promise.resolve()).then(function () { return failed; });
            },
            // After signing in (and on each visit): download the account's plans and notes that this
            // browser doesn't have (or has older copies of), then upload anything newer here.
            pull: function () {
                if (!FPAuth.user() || !window.fetch) return Promise.resolve(false);
                var get = function (q) { return fetch(FP.url(q), { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
                var local = {}; FPStore.list().forEach(function (m) { local[m.id] = m.modifiedAt || ''; });
                var gone = read(DELETED_KEY, {});
                var plans = get('/api/v1/plans.php?list=1').then(function (d) {
                    var want = ((d && d.plans) || []).filter(function (m) { return !gone[m.id] && (!(m.id in local) || (m.modifiedAt || '') > local[m.id]); });
                    return want.reduce(function (p, m) {
                        return p.then(function () { return get('/api/v1/plans.php?id=' + encodeURIComponent(m.id)); }).then(function (r) {
                            // Changed, renamed or deleted here while this was downloading? Then this browser's copy counts.
                            var here = r && r.plan && FPStore.get(r.plan.id);
                            if (r && r.plan && !read(DELETED_KEY, {})[r.plan.id] && !(here && (here.modifiedAt || '') >= (r.plan.modifiedAt || ''))) { FPStore.putLocal(r.plan); mark(r.plan.id, r.plan.modifiedAt); }
                        });
                    }, Promise.resolve());
                });
                var notes = get('/api/v1/notes.php').then(function (d) {
                    var mine = read(NOTES_KEY, []), seen = {};
                    if (!Array.isArray(mine)) mine = [];
                    // The account keeps one notes list. If this browser has no changes the account
                    // hasn't got, take the account's list as it is: edits and deletions made in
                    // other browsers then show up here instead of coming back as copies.
                    if (d && Array.isArray(d.notes) && notesHash(mine) === read(NOTES_SYNC_KEY, '')) {
                        var byKey = {}; mine.forEach(function (n) { byKey[(n.title || '') + '\u0000' + (n.content || '')] = n; });
                        var next = d.notes.map(function (n, i) {
                            var old = byKey[(n.title || '') + '\u0000' + (n.content || '')];
                            if (old) { if (n.category) old.category = n.category; return old; }
                            var t = n.updatedAt ? String(n.updatedAt).replace(' ', 'T') + 'Z' : new Date().toISOString();
                            return { id: 'note_' + Date.now() + '_' + i, title: n.title || 'Untitled', content: n.content || '', category: n.category || '', createdAt: t, updatedAt: t };
                        });
                        try { localStorage.setItem(NOTES_KEY, JSON.stringify(next)); localStorage.setItem(NOTES_SYNC_KEY, JSON.stringify(notesHash(next))); } catch (e) { /* ignore */ }
                        return;
                    }
                    mine.forEach(function (n) { seen[(n.title || '') + '\u0000' + (n.content || '')] = 1; });
                    var added = 0;
                    ((d && d.notes) || []).forEach(function (n, i) {
                        var k = (n.title || '') + '\u0000' + (n.content || '');
                        if (seen[k]) return;
                        var t = n.updatedAt ? String(n.updatedAt).replace(' ', 'T') + 'Z' : new Date().toISOString();
                        mine.push({ id: 'note_' + Date.now() + '_' + i, title: n.title || 'Untitled', content: n.content || '', category: n.category || '', createdAt: t, updatedAt: t });
                        seen[k] = 1; added++;
                    });
                    if (added) { try { localStorage.setItem(NOTES_KEY, JSON.stringify(mine)); } catch (e) { /* ignore */ } }
                });
                return Promise.all([plans, notes]).then(function () {
                    document.dispatchEvent(new CustomEvent('fpd:plans-changed'));
                    FPSync.catchUp();
                    return true;
                });
            },
            // Upload plans saved before backups existed, or changed while offline.
            catchUp: function () {
                if (!FPAuth.user()) return;
                if (notesHash(read(NOTES_KEY, [])) !== read(NOTES_SYNC_KEY, '')) uploadNotes(false);
                Object.keys(read(DELETED_KEY, {})).slice(0, 30).forEach(function (id) { sendDelete(id); });
                var s = synced();
                FPStore.list().filter(function (m) { return s[m.id] !== m.modifiedAt; }).slice(0, 30)
                    .forEach(function (m, i) { setTimeout(function () { upload(m.id); }, 800 + i * 400); });
            }
        };
    })();
    window.addEventListener('pagehide', function () { FPSync.flush(); });

    // ---------------------------------------------------------------- accounts (Sign in with Google)
    var FPAuth = (function () {
        var root = document.documentElement, user = null, waiting = [], modal = null, gis = null;
        // Proof of a Google or Apple sign-in made on this page in the last three minutes. Only in memory, never
        // stored: Delete account can then use it instead of asking again. The server still checks its age itself.
        var recent = null;
        function remember(proof, removeLogin) { recent = { proof: proof, remove: removeLogin, at: Date.now() }; }
        try { user = JSON.parse(root.getAttribute('data-user') || 'null'); } catch (e) { user = null; }
        var clientId = root.getAttribute('data-google-client') || '';

        function initials(u) { return ((u.name || u.email || '?').trim()[0] || '?').toUpperCase(); }
        function avatar(u) {
            return u.picture ? '<img src="' + FP.esc(u.picture) + '" alt="" referrerpolicy="no-referrer">' : '<span>' + FP.esc(initials(u)) + '</span>';
        }
        function renderSlots() {
            document.querySelectorAll('[data-account]').forEach(function (el) {
                if (!user) {
                    el.innerHTML = '<button type="button" class="acct-signin" data-auth-open>Sign in</button>';
                    return;
                }
                el.innerHTML = '<button type="button" class="acct-btn" aria-haspopup="true" aria-expanded="false" title="' + FP.esc(user.email) + '">' + avatar(user) +
                    '<b>' + FP.esc((user.name || user.email).split(' ')[0]) + '</b></button>' +
                    '<div class="acct-menu" hidden><a class="acct-who" href="' + FP.esc(FP.url('/app/account')) + '" title="Open your account">' + avatar(user) + '<span><strong>' + FP.esc(user.name || 'Your account') + '</strong><span>' + FP.esc(user.email) + '</span></span>' + '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a>' +
                    '<p class="acct-note">Your plans and notes are saved to this account.</p>' +
                    '<button type="button" class="acct-out" data-auth-signout>Sign out</button><button type="button" class="acct-del" data-auth-delete>Delete account</button></div>';
            });
        }
        document.addEventListener('click', function (ev) {
            if (ev.target.closest('[data-auth-open]')) { open(''); return; }
            if (ev.target.closest('[data-auth-signout]')) { signOut(); return; }
            if (ev.target.closest('[data-auth-delete]')) openDelete();
            var btn = ev.target.closest('.acct-btn');
            document.querySelectorAll('.acct-menu').forEach(function (m) {
                var mine = btn && m.previousElementSibling === btn;
                m.hidden = mine ? !m.hidden : true;
                if (m.previousElementSibling) m.previousElementSibling.setAttribute('aria-expanded', m.hidden ? 'false' : 'true');
            });
        });

        function loadGis() {
            return gis || (gis = new Promise(function (resolve, reject) {
                var sc = document.createElement('script');
                sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
                sc.onload = resolve; sc.onerror = function () { gis = null; reject(); };
                document.head.appendChild(sc);
            }));
        }
        function setError(msg) { if (modal) { var e = modal.querySelector('[data-auth-error]'); e.textContent = msg || ''; e.hidden = !msg; } }
        function close() {
            if (!modal) return;
            modal.remove(); modal = null; waiting = [];
            document.removeEventListener('keydown', onKey);
        }
        function onKey(ev) { if (ev.key === 'Escape') close(); }
        // Email accounts and Apple use the apps' Firebase project, so one account works everywhere. The
        // password goes straight to Firebase; our server only gets the signed proof it returns.
        var fireKey = root.getAttribute('data-firebase') || '', fireProject = root.getAttribute('data-firebase-project') || '', appleSdk = null;
        var MESSAGES = {
            EMAIL_EXISTS: 'An account with this email already exists. Try logging in.', INVALID_LOGIN_CREDENTIALS: 'Email or password is incorrect.', EMAIL_NOT_FOUND: 'Email or password is incorrect.', INVALID_PASSWORD: 'Email or password is incorrect.',
            WEAK_PASSWORD: 'That password is too weak. Use at least 6 characters with letters and numbers.', PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'That password is too weak. Use at least 6 characters with letters and numbers.',
            INVALID_EMAIL: 'Enter a valid email address.', TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many attempts. Please wait a few minutes and try again.', USER_DISABLED: 'This account has been disabled. Please contact us.'
        };
        function fire(method, body) {
            return fetch('https://identitytoolkit.googleapis.com/v1/accounts:' + method + '?key=' + encodeURIComponent(fireKey), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
                .catch(function () { throw new Error('No connection. Check your internet and try again.'); })
                .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) {
                    if (r.ok) return d;
                    var code = String((d.error || {}).message || '').split(/[ :]/)[0], e = new Error(MESSAGES[code] || 'Something went wrong. Please try again.'); e.code = code; throw e;
                }); });
        }
        function toServer(body) {
            return fetch(FP.url('/api/v1/auth.php'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) })
                .then(function (r) { return r.json(); }).then(function (d) { if (!d || !d.ok) throw new Error((d && d.error) || 'Sign-in failed. Please try again.'); return d; });
        }
        // Loaded when the window opens, so that Apple's window can open directly on the click.
        function loadApple() {
            var from = 'https://www.gstatic.com/firebasejs/12.7.0/';
            return appleSdk || (appleSdk = Promise.all([import(from + 'firebase-app.js'), import(from + 'firebase-auth.js')]).then(function (m) {
                var app = m[0].initializeApp({ apiKey: fireKey, authDomain: fireProject + '.firebaseapp.com', projectId: fireProject });
                return { lib: m[1], auth: m[1].initializeAuth(app, { persistence: m[1].inMemoryPersistence, popupRedirectResolver: m[1].browserPopupRedirectResolver }) };
            }).catch(function () { appleSdk = null; throw new Error('Apple sign-in could not be loaded. Check your internet and try again.'); }));
        }
        /** Resolves to { token, name, remove() }, or null when the person closed Apple's window. */
        function askApple(sdk) {
            var provider = new sdk.lib.OAuthProvider('apple.com'); provider.addScope('email'); provider.addScope('name');
            return sdk.lib.signInWithPopup(sdk.auth, provider).then(function (r) {
                return r.user.getIdToken().then(function (t) { return { token: t, name: r.user.displayName || '', remove: function () { return r.user.delete(); } }; });
            }).catch(function (e) {
                var c = String(e && e.code);
                if (/popup-closed-by-user|cancelled-popup-request|user-cancelled/.test(c)) return null;
                if (/popup-blocked/.test(c)) throw new Error('Your browser blocked Apple’s window. Allow pop-ups for this site and try again.');
                if (/unauthorized-domain/.test(c)) throw new Error('Apple sign-in isn’t switched on for this website address yet.');
                if (/account-exists/.test(c)) throw new Error('You already have an account with this email. Log in the way you did before.');
                throw new Error('Apple sign-in didn’t work. Try again or use email.');
            });
        }
        var APPLE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.4 12.7c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7c1.3 0 2.1-1.1 2.8-2.2.9-1.3 1.3-2.5 1.3-2.6 0 0-2.5-1-2.5-3.8ZM14.1 5.8c.6-.8 1.1-1.9 1-3-.9 0-2.1.6-2.7 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2.1-.5 2.7-1.3Z"/></svg>';
        function field(type, name, label, hint, auto, extra) {
            return '<label class="auth-field"><span>' + label + '</span><span class="auth-in"><input type="' + type + '" name="' + name + '" placeholder="' + hint + '" autocomplete="' + auto + '" required ' + (extra || '') + '>' +
                (type === 'password' ? '<button type="button" class="auth-eye" data-eye aria-label="Show password" aria-pressed="false">Show</button>' : '') + '</span></label>';
        }
        function showEye(m) {
            m.addEventListener('click', function (ev) {
                var b = ev.target.closest('[data-eye]'); if (!b) return;
                var i = b.previousElementSibling, on = i.type === 'password'; i.type = on ? 'text' : 'password';
                b.textContent = on ? 'Hide' : 'Show'; b.setAttribute('aria-label', on ? 'Hide password' : 'Show password'); b.setAttribute('aria-pressed', String(on)); i.focus();
            });
        }
        function busy(on, text) {
            if (!modal) return;
            modal.classList.toggle('is-busy', on);
            modal.querySelectorAll('form button, form input, .auth-apple, .auth-foot button').forEach(function (b) { b.disabled = on; });
            var go = modal.querySelector('.auth-go'); if (go) go.textContent = on ? 'Please wait…' : text;
        }
        function open(reason, mode) {
            if (user) return;
            if (modal) { if (reason) modal.querySelector('[data-auth-reason]').textContent = reason; return; }
            modal = document.createElement('div');
            modal.className = 'auth-modal';
            modal.innerHTML = '<div class="auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-title" tabindex="-1">' +
                '<button type="button" class="auth-x" aria-label="Close">&times;</button>' +
                '<div class="auth-logo"><img src="' + FP.url('/apple-touch-icon.png') + '" alt=""></div>' +
                '<h2 id="auth-title"></h2><p data-auth-reason></p><div data-auth-body></div></div>';
            document.body.appendChild(modal);
            modal.addEventListener('click', function (ev) {
                if (ev.target === modal || ev.target.closest('.auth-x')) { close(); return; }
                var to = ev.target.closest('[data-auth-mode]'); if (to) show(to.getAttribute('data-auth-mode'));
                if (ev.target.closest('.auth-apple')) apple();
                if (ev.target.closest('[data-auth-forgot]')) forgot();
            });
            showEye(modal);
            modal.addEventListener('submit', function (ev) { ev.preventDefault(); if (modal.getAttribute('data-mode') === 'login') login(); else register(); });
            document.addEventListener('keydown', onKey);
            show(mode || 'login');
            modal.querySelector('.auth-card').focus();
            if (fireKey) loadApple().catch(function () { /* said on the click */ });

            function show(m) {
                var kept = modal.querySelector('[name=email]'), email = kept ? kept.value : '', reg = m === 'register';
                modal.setAttribute('data-mode', m);
                modal.querySelector('#auth-title').textContent = !fireKey ? 'Sign in to save' : reg ? 'Create account' : 'Welcome back';
                modal.querySelector('[data-auth-reason]').textContent = reason || (reg ? 'Back up your plans and open them on any computer.' : 'Sign in to save your plans and notes and open them on any computer.');
                modal.querySelector('[data-auth-body]').innerHTML = (fireKey ? '<button type="button" class="auth-apple">' + APPLE + 'Sign in with Apple</button>' : '') +
                    '<div class="auth-google" data-auth-google>' + (clientId ? '<span class="auth-loading">Loading Google sign-in…</span>' : '') + '</div>' +
                    (fireKey ? '<div class="auth-or"><span>' + (reg ? 'or create one with email' : 'or sign in with email') + '</span></div><form novalidate>' +
                        (reg ? field('text', 'name', 'Name', 'Your name', 'name', 'maxlength="120"') : '') + field('email', 'email', 'Email', 'you@example.com', 'email', 'maxlength="190"') +
                        (reg ? field('password', 'password', 'Password', 'At least 6 characters', 'new-password') : field('password', 'password', 'Password', 'Your password', 'current-password') + '<button type="button" class="auth-forgot" data-auth-forgot>Forgot password?</button>') +
                        '<p class="auth-error" data-auth-error role="alert" hidden></p><p class="auth-ok" data-auth-ok role="status" hidden></p>' +
                        '<button type="submit" class="auth-go">' + (reg ? 'Create account' : 'Log in') + '</button></form>' +
                        '<p class="auth-foot">' + (reg ? 'Already have an account? <button type="button" data-auth-mode="login">Log in</button>' : 'Don’t have an account? <button type="button" data-auth-mode="register">Create one</button>') + '</p>'
                        : '<p class="auth-error" data-auth-error role="alert" hidden></p>') +
                    '<p class="auth-small">We only use your name, email and profile photo. <a href="' + FP.url('/privacy-policy') + '" target="_blank" rel="noopener">Privacy policy</a></p>';
                if (email && modal.querySelector('[name=email]')) modal.querySelector('[name=email]').value = email;
                google();
            }
            function google() {
                var slot = modal.querySelector('[data-auth-google]');
                if (!clientId) { if (!fireKey) setError('Sign-in isn\'t set up on this site yet. An admin can add the Google client ID in Admin → Site Settings.'); return; }
                loadGis().then(function () {
                    if (!modal || !slot.isConnected) return;
                    window.google.accounts.id.initialize({ client_id: clientId, callback: onCredential, ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true });
                    slot.innerHTML = '';
                    window.google.accounts.id.renderButton(slot, { theme: 'outline', size: 'large', shape: 'rectangular', text: 'signin_with', logo_alignment: 'center', width: Math.min(400, Math.max(200, slot.clientWidth)) });
                }).catch(function () { slot.innerHTML = '<span class="auth-loading">Google sign-in could not be loaded.</span>'; });
            }
            function values() {
                var f = modal.querySelector('form'), v = { name: f.elements.name ? f.elements.name.value.trim() : '', email: f.elements.email.value.trim(), password: f.elements.password.value };
                f.querySelectorAll('[aria-invalid]').forEach(function (i) { i.removeAttribute('aria-invalid'); });
                modal.querySelector('[data-auth-ok]').hidden = true; setError('');
                return v;
            }
            function wrong(name, text) { var i = modal.querySelector('[name=' + name + ']'); setError(text); i.setAttribute('aria-invalid', 'true'); i.focus(); return false; }
            function valid(v, reg) {
                if (reg && !v.name) return wrong('name', 'Name is required.');
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) return wrong('email', 'Enter a valid email address.');
                if (v.password !== null && v.password.length < 6) return wrong('password', 'Password must be at least 6 characters.');
                return true;
            }
            function finish(token, name) {
                return toServer({ action: 'firebase', token: token, name: name }).then(function (d) { signedIn(d.user); });
            }
            function login() {
                var v = values(); if (!valid(v)) return;
                busy(true);
                fire('signInWithPassword', { email: v.email, password: v.password, returnSecureToken: true }).then(function (d) { return finish(d.idToken, d.displayName || ''); })
                    .catch(function (e) { busy(false, 'Log in'); setError(e.message); });
            }
            function register() {
                var v = values(); if (!valid(v, true)) return;
                busy(true);
                fire('signUp', { email: v.email, password: v.password, returnSecureToken: true }).then(function (d) {
                    // The name goes to Firebase for the apps; signing in works even if that fails.
                    return fire('update', { idToken: d.idToken, displayName: v.name, returnSecureToken: true }).catch(function () { return d; }).then(function (u) { return finish(u.idToken || d.idToken, v.name); });
                }).catch(function (e) { busy(false, 'Create account'); if (e.code === 'EMAIL_EXISTS') wrong('email', e.message); else setError(e.message); });
            }
            function forgot() {
                var v = values(); v.password = null;
                if (!v.email) { wrong('email', 'Enter your email above to reset your password.'); return; }
                if (!valid(v)) return;
                busy(true);
                fire('sendOobCode', { requestType: 'PASSWORD_RESET', email: v.email }).catch(function (e) { if (e.code !== 'EMAIL_NOT_FOUND') throw e; }).then(function () {
                    busy(false, 'Log in');
                    var ok = modal.querySelector('[data-auth-ok]'); ok.textContent = 'If an account exists for ' + v.email + ', we’ve sent a link to reset your password.'; ok.hidden = false;
                }).catch(function (e) { busy(false, 'Log in'); setError(e.message); });
            }
            function apple() {
                var label = modal.querySelector('.auth-go').textContent; setError('');
                loadApple().then(function (sdk) { busy(true); return askApple(sdk); }).then(function (r) { if (!r) { busy(false, label); return; } return finish(r.token, r.name).then(function () { remember({ token: r.token }, r.remove); }); })
                    .catch(function (e) { busy(false, label); setError(e.message); });
            }
        }
        // One window (Android: DeleteAccountDialog.kt). Deleting needs the word DELETE and proof of who it is,
        // so nobody can do it on a computer that was left signed in: the password here, or Google or Apple once more.
        function openDelete() {
            if (!user || modal) return;
            var way = user.method === 'password' && fireKey ? 'password' : user.method === 'apple' && fireKey ? 'apple' : 'google', LABEL = 'Delete forever';
            modal = document.createElement('div');
            modal.className = 'auth-modal';
            modal.innerHTML = '<div class="auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-title" tabindex="-1">' +
                '<button type="button" class="auth-x" aria-label="Close">&times;</button>' +
                '<h2 id="auth-title">Delete your account?</h2>' +
                '<div data-auth-body><p>This permanently deletes your account (' + FP.esc(user.email) + ') and all plans and notes saved in it, on the web and in the phone apps. It can’t be undone. Download plans you want to keep first.</p>' +
                '<p>Deleting your account doesn’t cancel a Premium subscription; cancel it in Google Play or the App Store.</p>' +
                '<form novalidate>' + (way === 'password' ? field('password', 'password', 'Password', 'Your password', 'current-password') : '') +
                '<label class="auth-field"><span>Type <b>DELETE</b> in capital letters to confirm.</span><span class="auth-in"><input type="text" name="typed" placeholder="DELETE" autocomplete="off" autocapitalize="characters" spellcheck="false"></span></label>' +
                '<p class="auth-error" data-auth-error role="alert" hidden></p>' +
                '<div class="auth-pair"><button type="button" class="acct-keep">Cancel</button><button type="submit" class="auth-go is-red" disabled>' + LABEL + '</button></div></form></div></div>';
            document.body.appendChild(modal);
            var form = modal.querySelector('form'), typed = form.elements.typed, secret = form.elements.password;
            var ready = function () { return typed.value.trim() === 'DELETE' && (!secret || !!secret.value); };
            var again = function (e) { busy(false, LABEL); setError(e.message.replace(' or use email', '')); };
            form.addEventListener('input', function () { modal.querySelector('.auth-go').disabled = !ready(); });
            modal.addEventListener('click', function (ev) { if (ev.target === modal || ev.target.closest('.auth-x, .acct-keep')) close(); });
            showEye(modal);
            form.addEventListener('submit', function (ev) {
                ev.preventDefault(); if (!ready()) return;
                setError('');
                var had = way !== 'password' && recent && Date.now() - recent.at < 180000 ? recent : null; recent = null;
                if (had) {
                    busy(true);
                    deleteWith(had.proof, had.remove).catch(function () { busy(false, LABEL); if (way === 'google') google2(); else setError('Please confirm once more with Apple.'); });
                    return;
                }
                if (way === 'google') { google2(); return; }
                if (way === 'apple') {
                    loadApple().then(function (sdk) { busy(true); return askApple(sdk); }).then(function (r) { if (!r) { busy(false, LABEL); return; } return deleteWith({ token: r.token }, r.remove); }).catch(again);
                    return;
                }
                busy(true);
                fire('signInWithPassword', { email: user.email, password: secret.value, returnSecureToken: true })
                    .then(function (d) { return deleteWith({ token: d.idToken }, function () { return fire('delete', { idToken: d.idToken }); }); })
                    .catch(function (e) { again(e.code === 'INVALID_LOGIN_CREDENTIALS' || e.code === 'INVALID_PASSWORD' ? new Error('The password is incorrect.') : e); });
            });
            document.addEventListener('keydown', onKey);
            (secret || typed).focus();
            if (way === 'apple') loadApple().catch(function () { /* said on the click */ });
            if (way === 'google') loadGis().catch(function () { /* said on the click */ });
            // Google only opens its window from its own button, so that button takes the form's place.
            function google2() {
                form.innerHTML = '<p class="auth-last">Confirm with the same Google account to delete it now.</p><div class="auth-google" data-auth-google><span class="auth-loading">Loading Google…</span></div>' +
                    '<p class="auth-error" data-auth-error role="alert" hidden></p><button type="button" class="acct-keep">Cancel</button>';
                form.querySelector('.acct-keep').focus();
                var slot = form.querySelector('[data-auth-google]');
                loadGis().then(function () {
                    if (!modal || !slot.isConnected) return;
                    google.accounts.id.initialize({ client_id: clientId, callback: function (resp) { setError(''); deleteWith({ credential: resp && resp.credential }).catch(function (e) { setError(e.message); }); }, ux_mode: 'popup', auto_select: false, login_hint: user.email });
                    slot.innerHTML = '';
                    google.accounts.id.renderButton(slot, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 280 });
                }).catch(function () { slot.innerHTML = ''; setError('Could not load Google. Check your internet connection and try again.'); });
            }
        }
        /** proof: { credential } from Google or { token } from Firebase; removeLogin then deletes the Firebase sign-in. */
        function deleteWith(proof, removeLogin) {
            return toServer(Object.assign({ action: 'delete' }, proof)).then(function (d) {
                user = null;               // nothing may save into this browser after the wipe
                FPStore.clearLocal();
                if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect();
                return (removeLogin ? removeLogin() : Promise.resolve()).then(function () { return d.app; }, function () { return true; });
            }).then(function (loginLeft) {
                var leave = function () { location.href = FP.url('/app'); };
                if (!modal) { leave(); return; }
                modal.querySelector('h2').textContent = 'Your account is deleted';
                modal.querySelector('[data-auth-body]').innerHTML = '<p>Your plans and notes are gone from our server and this browser.</p>' +
                    (loginLeft ? '<p>You also used the phone app. To remove your app sign-in too, sign in there once more and choose Delete account.</p>' : '') + '<button type="button" class="acct-keep">Done</button>';
                modal.querySelector('.auth-x').remove(); modal.classList.remove('is-busy');
                modal.querySelector('.acct-keep').focus();
                close = leave;
            });
        }
        function onCredential(resp) {
            setError('');
            fetch(FP.url('/api/v1/auth.php'), {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
                body: JSON.stringify({ action: 'google', credential: resp && resp.credential })
            }).then(function (r) { return r.json(); }).then(function (d) {
                if (!d || !d.ok || !d.user) throw new Error((d && d.error) || 'Sign-in failed.');
                remember({ credential: resp.credential });
                signedIn(d.user);
            }).catch(function (e) { setError(e.message || 'Sign-in failed. Please try again.'); });
        }
        function signedIn(u) {
            user = u;
            root.setAttribute('data-user', JSON.stringify(u));
            var run = waiting; waiting = [];
            close(); renderSlots();
            document.dispatchEvent(new CustomEvent('fpd:auth', { detail: { user: u } }));
            FPSync.pull();
            run.forEach(function (cb) { try { cb(); } catch (e) { /* ignore */ } });
        }
        function signOut() {
            recent = null;
            // Let an open editor save a pending edit first, so it is counted and uploaded.
            document.dispatchEvent(new CustomEvent('fpd:flush'));
            var st = FPSync.status();
            // Upload what is left first; only ask if that fails (e.g. offline).
            (st.synced < st.total ? FPSync.syncAll() : Promise.resolve(0)).then(function (failed) {
                if (failed && !confirm('Some changes have not reached your account yet. Sign out anyway? Unsaved changes on this computer will be lost.')) return;
                FPSync.flush();
                finishSignOut();
            });
        }
        function finishSignOut() {
            fetch(FP.url('/api/v1/auth.php'), {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ action: 'signout' })
            }).catch(function () { /* ignore */ }).then(function () {
                if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect();
                user = null;               // nothing may save into this browser after the wipe
                FPStore.clearLocal();
                location.href = FP.url('/app');
            });
        }
        return {
            user: function () { return user; },
            open: open,
            // Run cb now if signed in, otherwise after the user signs in.
            require: function (cb, reason) { if (user) { cb(); return true; } waiting.push(cb); open(reason); return false; },
            render: renderSlots
        };
    })();
    FPAuth.render();
    document.addEventListener('fpd:plans-changed', function () { document.querySelectorAll('[data-plans]').forEach(function (el) { if (typeof renderPlans === 'function') renderPlans(el); }); });
    // Bring in plans and notes saved in other browsers (at most every 2 minutes).
    setTimeout(function () {
        if (!FPAuth.user()) return;
        var last = 0; try { last = +sessionStorage.getItem('fpd_pulled') || 0; } catch (e) { /* ignore */ }
        if (Date.now() - last < 120000) { FPSync.catchUp(); return; }
        try { sessionStorage.setItem('fpd_pulled', String(Date.now())); } catch (e) { /* ignore */ }
        FPSync.pull();
    }, 800);

    window.FPStore = FPStore;
    window.FP = FP;
    window.FPSync = FPSync;
    window.FPAuth = FPAuth;

    // Backup status + "Sync now" on the Saved Plans page.
    var syncBox = document.getElementById('sync-status');
    if (syncBox) {
        var label = syncBox.querySelector('[data-sync-label]'), btn = syncBox.querySelector('[data-sync-now]');
        var show = function () {
            var st = FPSync.status();
            syncBox.classList.toggle('is-ok', st.total > 0 && st.synced === st.total);
            label.textContent = st.total === 0 ? 'No plans to back up yet.'
                : st.synced === st.total ? 'All ' + st.total + ' plan' + (st.total > 1 ? 's are' : ' is') + ' saved to your account.'
                : FPSync.isFull() ? 'Online backup is full. New plans are saved in this browser only, until you sign out. Delete plans you no longer need to make room.'
                : st.synced + ' of ' + st.total + ' plans saved to your account.';
        };
        document.addEventListener('fpd:synced', show);
        btn.addEventListener('click', function () {
            btn.disabled = true; label.textContent = 'Syncing…';
            FPSync.syncAll().then(function (failed) {
                btn.disabled = false; show();
                if (failed) label.textContent += ' ' + failed + ' could not be sent — check your connection and try again.';
            });
        });
        show();
    }

    // ---------------------------------------------------------------- header
    var toggle = document.querySelector('.ah-toggle');
    var nav = document.getElementById('app-nav');
    if (toggle && nav) {
        toggle.addEventListener('click', function () {
            var open = nav.classList.toggle('open');
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
    }

    // ---------------------------------------------------------------- tabs
    document.querySelectorAll('[data-tabs]').forEach(function (group) {
        var buttons = group.querySelectorAll('[data-tab]');
        buttons.forEach(function (btn) {
            btn.addEventListener('click', function () {
                buttons.forEach(function (b) { b.classList.toggle('is-active', b === btn); b.setAttribute('aria-selected', b === btn ? 'true' : 'false'); });
                document.querySelectorAll('[data-tab-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-tab-panel') !== btn.getAttribute('data-tab'); });
                try { history.replaceState(null, '', '#' + btn.getAttribute('data-tab')); } catch (e) { /* ignore */ }
            });
        });
        var hash = location.hash.slice(1);
        var initial = hash && group.querySelector('[data-tab="' + hash + '"]');
        if (initial) initial.click();
    });

    // ---------------------------------------------------------------- recent plans (dashboard + plans page)
    var MENU = [['view3d', 'cube', '3D view'], ['export', 'share', 'Export'], ['rename', 'pencil', 'Rename'], ['duplicate', 'copy', 'Duplicate'], ['download', 'download', 'Download (.json)'], ['delete', 'trash', 'Delete']];
    function planCard(p, plan, withActions) {
        var name = FP.esc(p.name || 'Untitled plan'), rooms = ((plan || {}).rooms || []).length;
        return '<article class="plan-card" data-id="' + FP.esc(p.id) + '">' +
            '<a class="pc-main" href="' + FP.esc(FP.url('/app/editor?plan=' + encodeURIComponent(p.id))) + '">' +
            '<span class="pc-pic"><canvas class="plan-pic" aria-hidden="true"></canvas></span>' +
            '<span class="pc-text"><h3>' + name + '</h3><span class="pc-meta">' + (withActions ? rooms + (rooms === 1 ? ' room · ' : ' rooms · ') : '') + FP.esc(FP.relTime(p.modifiedAt)) + '</span></span></a>' +
            (withActions ? '<button type="button" class="pc-more" data-more aria-expanded="false" aria-label="More for ' + name + '">' + FPUI.icon('more') + '</button><div class="pc-menu" hidden>' +
                MENU.map(function (m) { return '<button type="button" data-act="' + m[0] + '"' + (m[0] === 'delete' ? ' class="danger"' : '') + '>' + FPUI.icon(m[1]) + m[2] + '</button>'; }).join('') + '</div>' : '') +
            '</article>';
    }
    function sortPlans(list, by) {
        if (by === 'name') return list.sort(function (a, b) { return (a.name || '').localeCompare(b.name || ''); });
        if (by === 'oldest') return list.sort(function (a, b) { return (a.createdAt || '').localeCompare(b.createdAt || ''); });
        return list;
    }
    var sortEl = document.getElementById('plan-sort');
    function renderPlans(el) {
        var max = parseInt(el.getAttribute('data-max') || '0', 10);
        var withActions = el.hasAttribute('data-actions');
        var plans = FPStore.list(), total = plans.length;
        if (withActions && sortEl) plans = sortPlans(plans, sortEl.value);
        if (max) plans = plans.slice(0, max);
        var data = plans.map(function (p) { return FPStore.get(p.id); });
        var one = function (attr) { var q = el.getAttribute(attr); return q ? document.querySelector(q) : null; };
        var empty = one('data-empty'), section = one('data-section'), count = one('data-count'), sync = withActions && document.getElementById('sync-status');
        if (empty) empty.hidden = total > 0;
        if (section) section.hidden = total === 0;
        if (sync) sync.hidden = total === 0;
        if (count) count.textContent = total + (total === 1 ? ' saved plan' : ' saved plans');
        el.innerHTML = plans.map(function (p, i) { return planCard(p, data[i], withActions); }).join('');
        el.querySelectorAll('canvas.plan-pic').forEach(function (c, i) { FPUI.thumb(c, data[i], 7); });
        var next = document.getElementById('continue');
        if (next) {
            next.hidden = !total;
            if (total) {
                next.href = FP.url('/app/editor?plan=' + encodeURIComponent(plans[0].id));
                next.querySelector('small').textContent = (plans[0].name || 'Untitled plan') + ' · ' + FP.relTime(plans[0].modifiedAt);
                FPUI.thumb(next.querySelector('canvas'), data[0], 5);
            }
        }
    }
    function renderAllPlans() { document.querySelectorAll('[data-plans]').forEach(renderPlans); }
    function closePlanMenus(but) {
        document.querySelectorAll('.pc-menu').forEach(function (m) { if (m !== but) { m.hidden = true; m.previousElementSibling.setAttribute('aria-expanded', 'false'); } });
    }
    document.querySelectorAll('[data-plans]').forEach(function (el) {
        renderPlans(el);
        el.addEventListener('click', function (ev) {
            var card = ev.target.closest('.plan-card'); if (!card) return;
            var more = ev.target.closest('[data-more]');
            if (more) {
                var menu = more.nextElementSibling; closePlanMenus(menu);
                menu.hidden = !menu.hidden; more.setAttribute('aria-expanded', String(!menu.hidden));
                if (!menu.hidden) { menu.querySelector('button').focus(); menu.scrollIntoView({ block: 'nearest' }); }
                return;
            }
            var act = ev.target.closest('[data-act]'); if (!act) return;
            var id = card.getAttribute('data-id'), a = act.getAttribute('data-act'), name = (FPStore.get(id) || {}).name || 'Untitled plan';
            closePlanMenus();
            if (a === 'view3d') location.href = FP.url('/app/3d?plan=' + encodeURIComponent(id));
            else if (a === 'export') location.href = FP.url('/app/editor?plan=' + encodeURIComponent(id) + '&export=1');
            else if (a === 'rename') FPUI.askName({ title: 'Rename plan', icon: 'pencil', value: name }).then(function (n) { if (n) { FPStore.rename(id, n); renderPlans(el); } });
            else if (a === 'duplicate') { FPStore.duplicate(id); renderPlans(el); }
            else if (a === 'download') FPStore.download(id);
            else if (a === 'delete') FPUI.confirmDelete('Delete this plan?', '“' + name + '” will be deleted. This can’t be undone.').then(function (ok) { if (ok) { FPStore.remove(id); renderPlans(el); } });
        });
    });
    document.addEventListener('click', function (ev) { if (!ev.target.closest('[data-more], .pc-menu')) closePlanMenus(); });
    document.addEventListener('keydown', function (ev) {
        var open = ev.key === 'Escape' && document.querySelector('.pc-menu:not([hidden])');
        if (open) { closePlanMenus(); open.previousElementSibling.focus(); }
    });
    if (sortEl) {
        try { sortEl.value = localStorage.getItem('fpd_sort') || 'recent'; } catch (e) { /* ignore */ }
        if (!sortEl.value) sortEl.value = 'recent';
        renderAllPlans();
        sortEl.addEventListener('change', function () { try { localStorage.setItem('fpd_sort', sortEl.value); } catch (e) { /* ignore */ } renderAllPlans(); });
    }
    var resizeTimer; window.addEventListener('resize', function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(renderAllPlans, 200); });
    var greeting = document.getElementById('greeting');
    if (greeting) {
        var hour = new Date().getHours(), who = ((FPAuth.user() || {}).name || '').trim().split(/\s+/)[0];
        greeting.textContent = (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening') + (who ? ', ' + who : '');
    }
    var importInput = document.getElementById('plan-import');
    if (importInput) {
        importInput.addEventListener('change', function () {
            if (!importInput.files[0]) return;
            FPStore.importFile(importInput.files[0], function () { document.querySelectorAll('[data-plans]').forEach(renderPlans); });
            importInput.value = '';
        });
    }

    // ---------------------------------------------------------------- template lightbox + filters
    var lb = document.getElementById('lightbox');
    if (lb) {
        var lbImg = lb.querySelector('img'), lbTitle = lb.querySelector('strong'), lbDl = lb.querySelector('[data-download]');
        var lbUse = lb.querySelector('[data-use-template]'), lbMeta = lb.querySelector('small');
        document.querySelectorAll('[data-template]').forEach(function (a) {
            a.addEventListener('click', function (ev) {
                ev.preventDefault();
                lbImg.src = a.getAttribute('href'); lbImg.alt = a.getAttribute('data-name');
                lbTitle.textContent = a.getAttribute('data-name');
                lbDl.setAttribute('href', a.getAttribute('href'));
                lbDl.setAttribute('download', a.getAttribute('data-name').replace(/[^\w\- ]+/g, '') + '.jpg');
                lbMeta.textContent = a.getAttribute('data-meta') || '';
                var use = a.getAttribute('data-use'); lbUse.hidden = !use;   // uploaded pictures have no plan behind them
                if (use) lbUse.setAttribute('href', use);
                lb.classList.add('open'); (use ? lbUse : lb.querySelector('[data-close]')).focus();
            });
        });
        var close = function () { lb.classList.remove('open'); };
        lb.addEventListener('click', function (ev) { if (ev.target === lb || ev.target.closest('[data-close]')) close(); });
        document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') close(); });
    }
    document.querySelectorAll('[data-filter-group]').forEach(function (group) {
        var buttons = group.querySelectorAll('[data-filter]');
        var items = document.querySelectorAll('[data-cat]');
        buttons.forEach(function (b) {
            b.addEventListener('click', function () {
                var f = b.getAttribute('data-filter');
                buttons.forEach(function (x) { x.classList.toggle('is-active', x === b); });
                items.forEach(function (it) { it.hidden = !(f === 'all' || it.getAttribute('data-cat') === f); });
            });
        });
        // Open a category from a link such as /app/templates#2bed.
        var start = location.hash && group.querySelector('[data-filter="' + location.hash.slice(1).replace(/[^\w-]/g, '') + '"]');
        if (start) start.click();
    });
})();
