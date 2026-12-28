/* Floor Plan Designer — 3D view (three.js). Reads a saved plan from browser storage
 * and builds walls (with door/window openings), floors, doors, windows and furniture.
 * Plan units are centimetres; the 3D scene uses metres (plan x → x, plan y → z). */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { createFurniture } from './furniture3d.js';

const root = document.getElementById('viewer');
const stage = document.getElementById('stage');
const SYMBOL_BASE = root.dataset.symbolsBase;
const M = 0.01;                          // cm → m
const BASE_WALL_H = 280;                 // cm, scaled by the wall height setting
const DOOR_H = 210, SILL_H = 90, WIN_TOP = 210, LOW_WALL_H = 110;
const DEFAULTS = { realFurniture: true, wallView: 'cutaway', wallHeight: 1, wallColor: '#ede8e0', floor: 'room', furniture: true, doors: true, doorsOpen: false, windows: true, labels: true, shadows: true };
// Typical heights (cm) for library categories, so furniture reads as 3D blocks.
const ITEM_H = { furniture: 55, tables: 75, desk: 75, appliance: 90, cooking: 90, dishwashers: 85, sinks: 85, bathtub: 55, toilet: 40, stairs: 120, architecture: 100, garden: 40, pool: 5, posts: 120, electrical: 30, havc: 60, communication: 40, basic: 40, doors: 5, windows: 5, gates: 120, linegates: 120, 'number-gates': 120, rooms: 2, custom: 2 };

// ?export=1: opened out of sight by the editor's export dialog (export.js), which owns the plan.
const isExport = new URLSearchParams(location.search).get('export') === '1' && window.parent !== window;
let opts = loadOpts();
function loadOpts() {
    try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem('fpd_3d') || '{}')); } catch (e) { return Object.assign({}, DEFAULTS); }
}
function saveOpts() { if (isExport) return; try { localStorage.setItem('fpd_3d', JSON.stringify(opts)); } catch (e) { /* ignore */ } }

// ------------------------------------------------------------------ plan
const params = new URLSearchParams(location.search);
const planId = params.get('plan');
// ?draft=1: the signed-out drawing the editor keeps in this tab (sessionStorage 'fpd_draft').
const isDraft = !planId && params.get('draft') === '1';
function readDraft() { try { return JSON.parse(sessionStorage.getItem('fpd_draft') || 'null'); } catch (e) { return null; } }
const plan = isExport ? window.parent.FPEditor.exportHost.plan() : planId && window.FPStore ? FPStore.get(planId) : (isDraft ? readDraft() : null);
if (planId) document.getElementById('back-link').href = FP.url('/app/editor?plan=' + encodeURIComponent(planId));
else if (isDraft) document.getElementById('back-link').href = FP.url('/app/editor');
const hasContent = plan && ((plan.walls || []).length || (plan.rooms || []).length);
if (!hasContent) {
    document.getElementById('empty').hidden = false;
    if (plan) document.getElementById('empty-text').textContent = 'This plan has no walls or rooms yet. Draw some in the editor first.';
    else if (planId) {
        document.getElementById('empty-text').textContent = 'That plan was not found in this browser.';
        // Maybe it is in the account but not downloaded here yet.
        if (window.FPAuth && FPAuth.user()) {
            document.getElementById('empty-text').textContent = 'Loading this plan from your account…';
            FPSync.pull().then(() => {
                if (FPStore.get(planId)) location.reload();
                else document.getElementById('empty-text').textContent = 'That plan was not found in your account.';
            });
        }
    }
    root.querySelectorAll('.ed-actions button').forEach(b => { b.disabled = true; });
} else {
    document.getElementById('plan-title').textContent = (plan.name || 'Untitled plan') + ' — 3D';
    document.title = (plan.name || 'Plan') + ' — 3D View — Floor Plan Designer';
    init();
}

function init() {
    // ------------------------------------------------------------------ renderer / scene
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute('aria-label', '3D view of the floor plan');
    stage.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#e8eef5');
    scene.fog = new THREE.Fog('#e8eef5', 40, 120);

    const camera = new THREE.PerspectiveCamera(52, 1, 0.05, 500);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 1;
    controls.maxDistance = 120;

    // Soft studio reflections so steel, ceramic and glass look like real materials.
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.45;
    scene.add(new THREE.HemisphereLight('#ffffff', '#c8ced4', 0.9));
    const sun = new THREE.DirectionalLight('#fff8ee', 1.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    scene.add(sun, sun.target);

    // ------------------------------------------------------------------ bounds
    const xs = [], ys = [];
    (plan.walls || []).forEach(w => { xs.push(w.x1, w.x2); ys.push(w.y1, w.y2); });
    (plan.rooms || []).forEach(r => (r.pts || []).forEach(p => { xs.push(p.x); ys.push(p.y); }));
    const b = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    const center = new THREE.Vector3((b.x0 + b.x1) / 2 * M, 0, (b.y0 + b.y1) / 2 * M);
    const span = Math.max((b.x1 - b.x0) * M, (b.y1 - b.y0) * M, 4);

    // Ground and sun cover the whole plan.
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(span * 6, span * 6), new THREE.MeshStandardMaterial({ color: '#d7dde3', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(center.x, -0.01, center.z); ground.receiveShadow = true;
    scene.add(ground);
    sun.position.set(center.x + span * 0.35, span * 2.2, center.z + span * 0.55);
    sun.target.position.copy(center);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.near = 0.1; sc.far = span * 4; sc.updateProjectionMatrix();

    // ------------------------------------------------------------------ textures
    function canvasTexture(draw, size = 512) {
        const c = document.createElement('canvas'); c.width = c.height = size;
        draw(c.getContext('2d'), size);
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        return t;
    }
    const rnd = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(12345);
    const floorTex = {
        wood: () => canvasTexture((x, s) => {
            const rows = 8, h = s / rows;
            for (let r = 0; r < rows; r++) {
                let xx = -rnd() * s;
                while (xx < s) {
                    const len = s * (0.45 + rnd() * 0.5), shade = 150 + rnd() * 40;
                    x.fillStyle = `rgb(${shade + 30},${shade - 15},${shade - 70})`; x.fillRect(xx, r * h, len, h);
                    x.strokeStyle = 'rgba(60,35,15,.12)';
                    for (let g = 0; g < 5; g++) { x.beginPath(); const gy = r * h + rnd() * h; x.moveTo(xx, gy); x.bezierCurveTo(xx + len / 3, gy + 3, xx + len * 2 / 3, gy - 3, xx + len, gy); x.stroke(); }
                    x.fillStyle = 'rgba(40,20,5,.45)'; x.fillRect(xx, r * h, 2, h); xx += len;
                }
                x.fillStyle = 'rgba(40,20,5,.4)'; x.fillRect(0, r * h, s, 2);
            }
        }),
        tiles: () => canvasTexture((x, s) => {
            x.fillStyle = '#b9b4ad'; x.fillRect(0, 0, s, s);
            const n = 2, t = s / n;
            for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = 228 + rnd() * 14; x.fillStyle = `rgb(${v},${v - 3},${v - 8})`; x.fillRect(i * t + 3, j * t + 3, t - 6, t - 6); }
        }),
        marble: () => canvasTexture((x, s) => {
            x.fillStyle = '#f4f3f1'; x.fillRect(0, 0, s, s);
            for (let v = 0; v < 14; v++) {
                x.strokeStyle = `rgba(120,120,130,${0.08 + rnd() * 0.15})`; x.lineWidth = 0.5 + rnd() * 2;
                x.beginPath(); let px = rnd() * s, py = 0; x.moveTo(px, py);
                while (py < s) { px += (rnd() - 0.5) * 60; py += 20 + rnd() * 30; x.lineTo(px, py); }
                x.stroke();
            }
            x.strokeStyle = 'rgba(150,150,150,.35)'; x.lineWidth = 2; x.strokeRect(0, 0, s, s);
        }),
        concrete: () => canvasTexture((x, s) => {
            x.fillStyle = '#a9adb1'; x.fillRect(0, 0, s, s);
            for (let i = 0; i < 9000; i++) { const v = 140 + rnd() * 60; x.fillStyle = `rgba(${v},${v},${v + 4},.35)`; x.fillRect(rnd() * s, rnd() * s, 2, 2); }
        })
    };
    const TILE_M = { wood: 2, tiles: 1.2, marble: 1.2, concrete: 3 };
    const texCache = {};
    // The plan's own floor pictures, repeated every 4 m as in the editor.
    function floorPicture(n) {
        if (texCache['p' + n]) return texCache['p' + n];
        const t = new THREE.Texture(loadSymbol('../floors/' + n + '.jpg')); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 4, 1 / 4); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        if (t.image.complete && t.image.naturalWidth) t.needsUpdate = true; else t.image.addEventListener('load', () => { t.needsUpdate = true; });
        return texCache['p' + n] = t;
    }
    function getFloorTex(kind) { return texCache[kind] || (texCache[kind] = floorTex[kind]()); }

    // ------------------------------------------------------------------ build
    const group = new THREE.Group(); scene.add(group);
    const labelGroup = new THREE.Group(); scene.add(labelGroup);
    const symbolImages = {};
    const materials = {
        wall: new THREE.MeshStandardMaterial({ color: opts.wallColor, roughness: 0.92 }),
        wallTop: new THREE.MeshStandardMaterial({ color: '#4a5560', roughness: 0.8 }),
        wallFaded: new THREE.MeshStandardMaterial({ color: opts.wallColor, roughness: 0.92, transparent: true, opacity: 0.12, depthWrite: false }),
        door: new THREE.MeshStandardMaterial({ color: '#8d6e63', roughness: 0.6 }),
        frame: new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.5 }),
        glass: new THREE.MeshPhysicalMaterial({ color: '#9fd3f0', transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0, side: THREE.DoubleSide }),
        side: new THREE.MeshStandardMaterial({ color: '#eceff1', roughness: 0.8 })
    };

    // The editor's pastel room colours are too pale in 3D light; use richer versions.
    const FLOOR_3D = { '#e3f2fd': '#78b2e6', '#e8f5e9': '#86c58a', '#fff3e0': '#efb862', '#fce4ec': '#e9889f', '#ede7f6': '#a08ad3', '#e0f7fa': '#67c8d6', '#f1f8e9': '#a7cf7c', '#eceff1': '#9eacb6' };
    function floorColor(c) {
        const key = String(c || '#e3f2fd').toLowerCase();
        if (FLOOR_3D[key]) return FLOOR_3D[key];
        const col = new THREE.Color(key); col.offsetHSL(0, 0.22, -0.18); return col;
    }
    function box(w, h, d, mat, cast = true) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.castShadow = cast; m.receiveShadow = true; return m;
    }
    // Place a box along a wall: s0..s1 cm from the wall start, between heights h0..h1 cm.
    // Wall boxes get a dark top face so the layout reads clearly from above.
    const solidWall = () => [materials.wall, materials.wall, materials.wallTop, materials.wall, materials.wall, materials.wall];
    let cutGroups = [], curWall = null, builtView = null;
    // Walk mode is always full height: low or cut-away walls only make sense from above.
    const wallView = () => (typeof mode !== 'undefined' && mode === 'walk' ? 'full' : opts.wallView);
    function wallPiece(w, ux, uy, ang, s0, s1, h0, h1, depth, mat) {
        const len = s1 - s0; if (len <= 0.5 || h1 - h0 <= 0.5) return null;
        const mid = (s0 + s1) / 2;
        const m = box(len * M, (h1 - h0) * M, depth * M, mat === materials.wall ? solidWall() : mat);
        m.position.set((w.x1 + ux * mid) * M, (h0 + h1) / 2 * M, (w.y1 + uy * mid) * M);
        m.rotation.y = -ang; m.userData.cad = mat === materials.wall ? 'WALLS' : 'WINDOWS';
        if (curWall) curWall.meshes.push(m);
        group.add(m); return m;
    }
    // Outward normal of an outside wall (plan units), or null for inside walls.
    const roomPolys = (plan.rooms || []).filter(r => r.pts && r.pts.length >= 3).map(r => r.pts);
    function inPoly(x, y, pts) {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const a = pts[i], c = pts[j];
            if (((a.y > y) !== (c.y > y)) && (x < (c.x - a.x) * (y - a.y) / (c.y - a.y) + a.x)) inside = !inside;
        }
        return inside;
    }
    function outwardNormal(w, ux, uy, t) {
        const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2, nx = -uy, ny = ux, off = t / 2 + 12;
        if (roomPolys.length) {
            const a = roomPolys.some(p => inPoly(mx + nx * off, my + ny * off, p));
            const c = roomPolys.some(p => inPoly(mx - nx * off, my - ny * off, p));
            if (a === c) return null;
            return a ? { x: -nx, y: -ny } : { x: nx, y: ny };
        }
        const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, sgn = (mx - cx) * nx + (my - cy) * ny >= 0 ? 1 : -1;
        const nearEdge = Math.min(Math.abs(mx - b.x0), Math.abs(mx - b.x1), Math.abs(my - b.y0), Math.abs(my - b.y1)) < t + 20;
        return nearEdge ? { x: nx * sgn, y: ny * sgn } : null;
    }
    // Fade outside walls that face the camera so the rooms behind them stay visible.
    let lastCut = '';
    function updateCutaway(force) {
        const on = mode === 'orbit' && builtView === 'cutaway';
        const key = on ? cutGroups.map(g => (g.n && (g.n.x * (camera.position.x - g.mx) + g.n.y * (camera.position.z - g.mz)) > 0) ? 1 : 0).join('') : 'off';
        if (key === lastCut && !force) return;
        lastCut = key;
        cutGroups.forEach((g, i) => {
            const fade = on && key[i] === '1';
            g.meshes.forEach(m => {
                if (m.userData.solid === undefined) m.userData.solid = m.material;
                if (m.userData.part === 'wall') { m.material = fade ? materials.wallFaded : m.userData.solid; m.castShadow = !fade; }
                else m.visible = !fade;
            });
        });
    }

    // Materials/textures made by build() for one scene (floors, labels, item tops). Shared ones
    // (the materials above, cached textures, furniture3d's cache) are never in this list.
    let owned = [];
    const own = (x) => { owned.push(x); return x; };
    function freeScene() {
        [group, labelGroup].forEach(g => g.traverse(o => { if (o.geometry && !o.isSprite) o.geometry.dispose(); }));
        owned.forEach(x => { if (x.map) x.map.dispose(); x.dispose(); });
        owned = [];
        group.clear(); labelGroup.clear();
    }
    function build() {
        freeScene();
        builtView = wallView();
        const wallH = builtView === 'low' ? LOW_WALL_H : BASE_WALL_H * opts.wallHeight;
        materials.wall.color.set(opts.wallColor); materials.wallFaded.color.set(opts.wallColor);
        cutGroups = []; lastCut = '';

        // Floors
        (plan.rooms || []).forEach(r => {
            if (!r.pts || r.pts.length < 3) return;
            const shape = new THREE.Shape(r.pts.map(p => new THREE.Vector2(p.x * M, -p.y * M)));
            const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI / 2);
            let mat;
            if (opts.floor === 'room' && r.pic && window.FPFloors[r.pic]) mat = own(new THREE.MeshStandardMaterial({ map: floorPicture(r.pic), roughness: 0.85 }));
            else if (opts.floor === 'room') mat = own(new THREE.MeshStandardMaterial({ color: floorColor(r.color), roughness: 0.9 }));
            else {
                const t = getFloorTex(opts.floor).clone(); t.needsUpdate = true; t.repeat.set(1 / TILE_M[opts.floor], 1 / TILE_M[opts.floor]);
                mat = own(new THREE.MeshStandardMaterial({ map: t, roughness: opts.floor === 'marble' ? 0.3 : 0.85 }));
            }
            const mesh = new THREE.Mesh(geo, mat); mesh.position.y = 0.002; mesh.receiveShadow = true; mesh.userData.cad = 'FLOORS'; group.add(mesh);
            if (opts.labels) labelGroup.add(makeLabel(r));
        });

        // Walls with openings
        (plan.walls || []).forEach(w => {
            const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1); if (L < 1) return;
            const ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L, ang = Math.atan2(uy, ux), t = w.t || 15;
            const n = outwardNormal(w, ux, uy, t);
            curWall = { n: n ? { x: n.x, y: n.y } : null, mx: (w.x1 + w.x2) / 2 * M, mz: (w.y1 + w.y2) / 2 * M, meshes: [] };
            cutGroups.push(curWall);
            const tag = (m, part) => { if (m) m.userData.part = part; return m; };
            const ops = (plan.openings || []).filter(o => o.wall === w.id)
                .map(o => ({ o, s0: Math.max(0, o.t * L - o.w / 2), s1: Math.min(L, o.t * L + o.w / 2) }))
                .sort((a, c) => a.s0 - c.s0);
            // Extend both ends by half the thickness so corners close.
            let cur = -t / 2;
            ops.forEach(({ o, s0, s1 }) => {
                tag(wallPiece(w, ux, uy, ang, cur, s0, 0, wallH, t, materials.wall), 'wall');
                const top = Math.min(o.kind === 'door' ? DOOR_H : WIN_TOP, wallH);
                tag(wallPiece(w, ux, uy, ang, s0, s1, top, wallH, t, materials.wall), 'wall');            // lintel
                if (o.kind === 'window') {
                    const sill = Math.min(SILL_H, top);
                    tag(wallPiece(w, ux, uy, ang, s0, s1, 0, sill, t, materials.wall), 'wall');            // sill wall
                    if (opts.windows && top - sill > 8) {
                        wallPiece(w, ux, uy, ang, s0, s1, sill, sill + 3, t + 4, materials.frame);          // sill board
                        const g = wallPiece(w, ux, uy, ang, s0 + 2, s1 - 2, sill + 3, top - 2, 2, materials.glass);
                        if (g) g.castShadow = false;
                        wallPiece(w, ux, uy, ang, (s0 + s1) / 2 - 2, (s0 + s1) / 2 + 2, sill + 3, top, 6, materials.frame); // mullion
                    }
                } else if (opts.doors && builtView !== 'low') {
                    const pv = addDoor(w, ux, uy, o, s0, s1, Math.min(DOOR_H, wallH) - 5);
                    if (pv) curWall.meshes.push(pv);
                }
                cur = s1;
            });
            tag(wallPiece(w, ux, uy, ang, cur, L + t / 2, 0, wallH, t, materials.wall), 'wall');
            curWall = null;
        });

        // Furniture
        if (opts.furniture) (plan.items || []).forEach(addItem);
    }

    function addDoor(w, ux, uy, o, s0, s1, h) {
        const width = s1 - s0, hs = o.hinge ? -1 : 1, side = o.flip ? -1 : 1;
        const nx = -uy, ny = ux, c = (s0 + s1) / 2;
        const hx = w.x1 + ux * (c - hs * width / 2), hy = w.y1 + uy * (c - hs * width / 2);
        const closed = Math.atan2(uy * hs, ux * hs), open = Math.atan2(ny * side, nx * side);
        // Rotate from the closed direction towards the open side by ~80°.
        let diff = open - closed; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
        const angle = opts.doorsOpen ? closed + diff * (80 / 90) : closed;
        const pivot = new THREE.Group(); pivot.position.set(hx * M, 0, hy * M); pivot.rotation.y = -angle;
        const leaf = box((width - 2) * M, h * M, 4 * M, materials.door); leaf.position.set((width / 2) * M, h / 2 * M, 0);
        const knob = box(0.03, 0.03, 0.09, materials.frame, false); knob.position.set((width - 12) * M, 1.0, 0);
        pivot.add(leaf, knob); pivot.userData.cad = 'DOORS'; group.add(pivot);
        return pivot;
    }

    function addItem(it) {
        const rot = -(it.rot || 0) * Math.PI / 180;
        // Realistic 3D model when the item type is known (beds, sofas, kitchen, bathroom, garden…).
        const model = opts.realFurniture ? createFurniture(it) : null;
        if (model) { model.position.set(it.x * M, 0, it.y * M); model.rotation.y = rot; model.userData.cad = 'FURNITURE'; group.add(model); return; }
        // Otherwise: symbols (arrows, labels, markers) lie flat on the floor; with realistic
        // furniture off, items are blocks with their symbol on top.
        const flat = opts.realFurniture;
        const h = flat ? 1 : (ITEM_H[it.cat] ?? 45);
        const topMat = own(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, transparent: flat }));
        const key = it.cat + '/' + it.file;
        const img = symbolImages[key] || (symbolImages[key] = loadSymbol(key));
        const apply = () => {
            const c = document.createElement('canvas'), res = 256;
            const ar = it.w / it.h; c.width = ar >= 1 ? res : Math.round(res * ar); c.height = ar >= 1 ? Math.round(res / ar) : res;
            const x = c.getContext('2d'); if (!flat) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
            x.drawImage(img, 0, 0, c.width, c.height);
            if (!owned.includes(topMat)) return;       // the scene was rebuilt before the image loaded
            const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; topMat.map = t; topMat.needsUpdate = true;
        };
        if (img.complete && img.naturalWidth) apply(); else img.addEventListener('load', apply, { once: true });
        const side = flat ? own(new THREE.MeshBasicMaterial({ visible: false })) : materials.side;
        const mats = [side, side, topMat, side, side, side];
        const m = new THREE.Mesh(new THREE.BoxGeometry(it.w * M, Math.max(h, 1) * M, it.h * M), mats);
        m.castShadow = h > 10; m.receiveShadow = true;
        m.position.set(it.x * M, Math.max(h, 1) / 2 * M, it.y * M);
        m.rotation.y = rot;
        // Arrows, texts and wiring marks are drawing symbols, not things: they stay out of 3D CAD files.
        if (!['basic', 'communication', 'rooms', 'doors', 'windows', 'electrical', 'custom'].includes(it.cat)) { m.userData.cad = 'FURNITURE'; m.userData.cadH = (ITEM_H[it.cat] ?? 45) * M; }
        group.add(m);
    }

    // ------------------------------------------------------------------ export (used by export.js)
    /** The first view of the plan as a canvas of w × h pixels. */
    async function picture(w, h) {
        await Promise.all(Object.values(symbolImages).map(i => i.complete ? null : new Promise(r => { i.addEventListener('load', r); i.addEventListener('error', r); })));
        renderer.setPixelRatio(1); renderer.setSize(w, h, false);
        camera.aspect = w / h; mode = 'orbit'; labelGroup.visible = opts.labels; resetView(); updateCutaway(true);
        renderer.render(scene, camera);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(renderer.domElement, 0, 0, w, h);   // same task: the drawing buffer isn't kept
        return c;
    }
    /** The building as flat surfaces in plan centimetres, z up: full walls, closed doors, furniture as closed boxes. */
    function faces() {
        const before = opts, out = [], v = new THREE.Vector3();
        const put = (layer, matrix, pts) => out.push({ layer, pts: pts.map(p => { v.set(...p).applyMatrix4(matrix); return [v.x / M, v.z / M, v.y / M]; }) });
        opts = Object.assign({}, opts, { wallView: 'full', furniture: true, realFurniture: true, doors: true, doorsOpen: false, windows: true });
        build(); group.updateMatrixWorld(true);
        group.children.forEach(top => {
            const layer = top.userData.cad; if (!layer) return;
            top.traverse(m => {
                if (!m.isMesh) return;
                const g = m.geometry;
                if (layer === 'FLOORS') {
                    const p = g.attributes.position, ix = g.index;
                    for (let i = 0; i < ix.count; i += 3) put(layer, m.matrixWorld, [0, 1, 2].map(k => { const n = ix.getX(i + k); return [p.getX(n), 0 - m.position.y, p.getZ(n)]; }));
                    return;
                }
                g.computeBoundingBox();
                const a = g.boundingBox.min.toArray(), z = g.boundingBox.max.toArray();
                if (top.userData.cadH) { const half = (z[1] - a[1]) / 2; a[1] = -half; z[1] = -half + top.userData.cadH; }
                const thin = [0, 1, 2].find(k => z[k] - a[k] < 1e-4);
                const c = (x, y, w) => [x ? z[0] : a[0], y ? z[1] : a[1], w ? z[2] : a[2]];
                const sides = [   // corners anticlockwise seen from outside, by axis: low side, high side
                    [[c(0, 0, 0), c(0, 0, 1), c(0, 1, 1), c(0, 1, 0)], [c(1, 0, 0), c(1, 1, 0), c(1, 1, 1), c(1, 0, 1)]],
                    [[c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1)], [c(0, 1, 0), c(0, 1, 1), c(1, 1, 1), c(1, 1, 0)]],
                    [[c(0, 0, 0), c(0, 1, 0), c(1, 1, 0), c(1, 0, 0)], [c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1)]]
                ];
                if (thin !== undefined) put(layer, m.matrixWorld, sides[thin][1]);     // a flat disc: one surface
                else sides.forEach(pair => pair.forEach(q => put(layer, m.matrixWorld, q)));
            });
        });
        opts = before; build();
        return out;
    }
    const dispose = () => { renderer.setAnimationLoop(null); renderer.dispose(); renderer.forceContextLoss(); };
    function loadSymbol(key) {
        const img = new Image(); img.decoding = 'async';
        img.src = SYMBOL_BASE + key.split('/').map(encodeURIComponent).join('/');
        return img;
    }

    function makeLabel(r) {
        const name = r.name || 'Room';
        const c = document.createElement('canvas'), x = c.getContext('2d'), fs = 48;
        x.font = `800 ${fs}px Mulish, sans-serif`;
        const w = Math.ceil(x.measureText(name).width) + 40; c.width = w; c.height = fs + 30;
        x.font = `800 ${fs}px Mulish, sans-serif`;
        x.fillStyle = 'rgba(0,29,54,.82)'; x.beginPath(); x.roundRect(0, 0, w, c.height, 18); x.fill();
        x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, w / 2, c.height / 2 + 2);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
        const s = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })));
        const hgt = 0.28; s.scale.set(hgt * w / c.height, hgt, 1);
        let cx = 0, cy = 0; r.pts.forEach(p => { cx += p.x; cy += p.y; });
        s.position.set(cx / r.pts.length * M, (wallView() === 'low' ? LOW_WALL_H : BASE_WALL_H * opts.wallHeight) * M + 0.4, cy / r.pts.length * M);
        s.renderOrder = 10;
        return s;
    }

    // ------------------------------------------------------------------ camera modes
    let mode = 'orbit';
    const walk = { yaw: 0, pitch: 0, keys: new Set(), joy: { x: 0, y: 0 }, look: null };
    const EYE = 1.6;
    // First view of the Android app (PerspectiveCamera.kt framing): far enough back that every
    // corner stays on screen however the view is turned.
    const FOV = 52;
    // The field of view covers the shorter side of the screen, as on the phone.
    function fitFov() {
        const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) / Math.min(1, camera.aspect);
        camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(t)); camera.updateProjectionMatrix();
    }
    // Near a corner of the largest room, looking along its longest free diagonal (WalkStart.kt).
    function walkStart() {
        const rooms = (plan.rooms || []).filter(r => r.pts && r.pts.length >= 3);
        if (!rooms.length) return null;
        const area = r => Math.abs(r.pts.reduce((s, p, i) => { const q = r.pts[(i + 1) % r.pts.length]; return s + p.x * q.y - q.x * p.y; }, 0));
        const pts = rooms.reduce((a, c) => (area(c) > area(a) ? c : a)).pts, pairs = [];
        pts.forEach((a, i) => pts.slice(i + 1).forEach(q => pairs.push([a, q])));
        pairs.sort((m, n) => Math.hypot(n[1].x - n[0].x, n[1].y - n[0].y) - Math.hypot(m[1].x - m[0].x, m[1].y - m[0].y));
        const free = pairs.find(([a, q]) => [0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9].every(t => inPoly(a.x + (q.x - a.x) * t, a.y + (q.y - a.y) * t, pts)));
        if (!free) return null;
        const [a, q] = free, gx = q.x - a.x, gy = q.y - a.y;
        return { x: a.x + gx * 0.2, y: a.y + gy * 0.2, yaw: Math.atan2(-gx, -gy) };
    }
    function resetView() {
        fitFov();
        if (mode === 'orbit') {
            const wallH = (builtView === 'low' ? LOW_WALL_H : BASE_WALL_H * opts.wallHeight) * M;
            const w = (b.x1 - b.x0) * M, d = (b.y1 - b.y0) * M, side = Math.max(w, d);
            const dist = Math.min(Math.max(side * 1.55, Math.hypot(w, d) * 1.21 + wallH * 0.16, side * 0.35, 1.2), Math.max(side * 6, 15));
            // A home with several rooms is seen from higher up, so its walls don't hide what is in them.
            const overview = (plan.rooms || []).length > 1;
            const yaw = THREE.MathUtils.degToRad(overview ? 60 : 35), pitch = THREE.MathUtils.degToRad(overview ? 52 : 18);
            controls.target.set(center.x, wallH / 2, center.z);
            camera.position.copy(controls.target).add(new THREE.Vector3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw)).multiplyScalar(dist));
            controls.update();
        } else {
            const start = walkStart();
            camera.position.set(start ? start.x * M : center.x, EYE, start ? start.y * M : center.z);
            walk.yaw = start ? start.yaw : 0; walk.pitch = 0;
        }
    }
    function setMode(m) {
        mode = m;
        if (wallView() !== builtView) build();
        root.querySelectorAll('[data-mode]').forEach(bn => bn.classList.toggle('is-active', bn.dataset.mode === m));
        controls.enabled = m === 'orbit';
        stage.classList.toggle('walk', m === 'walk');
        const touch = matchMedia('(pointer: coarse)').matches;
        document.getElementById('joystick').hidden = !(m === 'walk' && touch);
        labelGroup.visible = m === 'orbit' && opts.labels;
        document.getElementById('plan-sub').textContent = m === 'orbit'
            ? 'Drag to rotate · right-drag to pan · scroll or pinch to zoom'
            : (touch ? 'Joystick to move · drag to look around' : 'W A S D or arrow keys to move · drag to look around');
        resetView();
    }
    root.querySelectorAll('[data-mode]').forEach(bn => bn.addEventListener('click', () => setMode(bn.dataset.mode)));

    // Walk: drag to look
    const cv = renderer.domElement;
    cv.addEventListener('pointerdown', e => { if (mode !== 'walk') return; walk.look = { x: e.clientX, y: e.clientY, yaw: walk.yaw, pitch: walk.pitch }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => {
        if (mode !== 'walk' || !walk.look) return;
        walk.yaw = walk.look.yaw - (e.clientX - walk.look.x) * 0.005;
        walk.pitch = Math.max(-1.2, Math.min(1.2, walk.look.pitch - (e.clientY - walk.look.y) * 0.005));
    });
    const endLook = () => { walk.look = null; };
    cv.addEventListener('pointerup', endLook); cv.addEventListener('pointercancel', endLook);
    document.addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return; walk.keys.add(e.key.toLowerCase()); });
    document.addEventListener('keyup', e => walk.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => walk.keys.clear());

    // Walk: touch joystick
    const joy = document.getElementById('joystick'), knob = joy.querySelector('span');
    let joyId = null;
    joy.addEventListener('pointerdown', e => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); moveJoy(e); });
    joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) moveJoy(e); });
    const endJoy = () => { joyId = null; walk.joy.x = walk.joy.y = 0; knob.style.transform = ''; };
    joy.addEventListener('pointerup', endJoy); joy.addEventListener('pointercancel', endJoy);
    function moveJoy(e) {
        const r = joy.getBoundingClientRect(), max = r.width / 2 - 23;
        let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        const l = Math.hypot(dx, dy); if (l > max) { dx *= max / l; dy *= max / l; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        walk.joy.x = dx / max; walk.joy.y = dy / max;
    }

    function updateWalk(dt) {
        const k = walk.keys;
        let fwd = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) - walk.joy.y;
        let strafe = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0) + walk.joy.x;
        if (k.has('arrowleft')) walk.yaw += dt * 1.8;
        if (k.has('arrowright')) walk.yaw -= dt * 1.8;
        const speed = (k.has('shift') ? 3.2 : 1.6) * dt;
        const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw);
        camera.position.x += (fx * fwd - fz * strafe) * speed;
        camera.position.z += (fz * fwd + fx * strafe) * speed;
        camera.position.y = EYE;
        camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ');
    }

    // ------------------------------------------------------------------ settings panel
    const panel = document.getElementById('settings');
    function syncPanel() {
        document.getElementById('wall-height').value = opts.wallHeight;
        document.getElementById('wall-height-label').textContent = '(' + (BASE_WALL_H * opts.wallHeight / 100).toFixed(2) + ' m)';
        document.getElementById('floor-finish').value = opts.floor;
        root.querySelectorAll('[data-wallview]').forEach(bn => bn.classList.toggle('is-active', bn.dataset.wallview === opts.wallView));
        document.getElementById('wall-height').disabled = opts.wallView === 'low';
        root.querySelectorAll('#wall-colors [data-color]').forEach(s => s.classList.toggle('is-active', s.dataset.color === opts.wallColor));
        root.querySelectorAll('[data-opt]').forEach(c => { c.checked = !!opts[c.dataset.opt]; });
    }
    function changed(rebuild = true) {
        saveOpts(); syncPanel();
        renderer.shadowMap.enabled = opts.shadows; sun.castShadow = opts.shadows;
        scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
        if (rebuild) build();
        labelGroup.visible = mode === 'orbit' && opts.labels;
    }
    document.getElementById('wall-height').addEventListener('input', e => { opts.wallHeight = +e.target.value; changed(); });
    root.querySelectorAll('[data-wallview]').forEach(bn => bn.addEventListener('click', () => { opts.wallView = bn.dataset.wallview; changed(); }));
    document.getElementById('floor-finish').addEventListener('change', e => { opts.floor = e.target.value; changed(); });
    document.getElementById('wall-colors').addEventListener('click', e => { const s = e.target.closest('[data-color]'); if (!s) return; opts.wallColor = s.dataset.color; materials.wall.color.set(opts.wallColor); changed(false); });
    root.querySelectorAll('[data-opt]').forEach(c => c.addEventListener('change', () => { opts[c.dataset.opt] = c.checked; changed(); }));
    root.querySelector('[data-close="settings"]').addEventListener('click', () => { panel.hidden = true; });

    root.addEventListener('click', e => {
        const bn = e.target.closest('[data-cmd]'); if (!bn) return;
        const cmd = bn.dataset.cmd;
        if (cmd === 'settings') panel.hidden = !panel.hidden;
        else if (cmd === 'reset') resetView();
        else if (cmd === 'defaults') { opts = Object.assign({}, DEFAULTS); changed(); }
        else if (cmd === 'snapshot') {
            // Read the pixels in the same task as the render (the drawing buffer isn't preserved).
            renderer.render(scene, camera);
            const dataUrl = renderer.domElement.toDataURL('image/png');
            fetch(dataUrl).then(r => r.blob()).then(blob => FP.downloadBlob(blob, (plan.name || 'floor-plan').replace(/[^\w\- ]+/g, '_') + '-3d.png'));
        }
    });

    // ------------------------------------------------------------------ loop
    function resize() {
        const r = stage.getBoundingClientRect();
        renderer.setSize(r.width, r.height, false);
        camera.aspect = r.width / Math.max(1, r.height); fitFov();
    }
    window.addEventListener('resize', resize);
    const clock = new THREE.Clock();
    if (!isExport) renderer.setAnimationLoop(() => {
        const dt = Math.min(clock.getDelta(), 0.1);
        if (mode === 'orbit') controls.update(); else updateWalk(dt);
        updateCutaway(false);
        renderer.render(scene, camera);
    });

    // Snapshot reads the canvas right after a render, so no preserveDrawingBuffer is needed.
    renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); flash('3D graphics were reset by the browser. Reload the page to continue.'); });
    function flash(text) { const h = document.getElementById('hint'); h.textContent = text; h.hidden = false; clearTimeout(flash.t); flash.t = setTimeout(() => { h.hidden = true; }, 5000); }

    syncPanel(); changed(); resize(); setMode('orbit');
    flash('Walls facing you fade so every room is visible. Use Walk to look around inside.');
    window.FP3D = { scene, camera, controls, setMode, opts: () => opts, picture, faces, dispose };
}
