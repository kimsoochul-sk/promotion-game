// The 3D enterprise: six production lines, one per value chain. Draws what model.js worked out.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/OrbitControls.js';
import {RoundedBoxGeometry} from 'three/addons/RoundedBoxGeometry.js';
import {FLOWS, STAGES, SETUP} from './model.js';

const X = [-10.4, -5.2, 0, 5.2, 10.4], ROW = {hire: -13, idea: -7.8, procure: -2.6, produce: 2.6, order: 7.8, service: 13};
const LINKS = [['idea4', 'produce0'], ['procure3', 'produce2'], ['produce4', 'order2'], ['service4', 'order0'], ['hire3', 'idea2']];
const LOOK = {
  light: {floor: '#ffe3dc', pad: '#f3c9be', belt: '#4a3b37', body: '#fffaf7', trim: '#1a1817', crate: '#d08a45', person: '#7a5a50', ai: '#0084a8', jam: '#b3123f', sun: 2.5, sky: 1.6},
  dark: {floor: '#1c1512', pad: '#3a2b25', belt: '#0d0a08', body: '#d8c7bf', trim: '#6b544b', crate: '#d89a58', person: '#a98a7e', ai: '#22b4d0', jam: '#e2456e', sun: 1.7, sky: .9},
};

export function createScene({canvas, labels, onPick, calm}) {
  const R = new THREE.WebGLRenderer({canvas, antialias: true});
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 1, 300);
  const orbit = new OrbitControls(cam, canvas);
  Object.assign(orbit, {enableDamping: !calm, enableZoom: false, enablePan: false, minPolarAngle: .35, maxPolarAngle: 1.2, minAzimuthAngle: -.9, maxAzimuthAngle: .9});
  canvas.style.touchAction = 'pan-y'; // let a vertical swipe scroll the page
  const mat = Object.fromEntries(Object.keys(LOOK.light).filter(k => !['sun', 'sky'].includes(k)).map(k => [k, new THREE.MeshStandardMaterial({roughness: .75})]));
  const sky = new THREE.HemisphereLight('#fff', '#e8b9ac', 1), sun = new THREE.DirectionalLight('#fff4ea', 2);
  sun.position.set(-14, 26, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .04;
  Object.assign(sun.shadow.camera, {left: -24, right: 24, top: 24, bottom: -24, far: 70}); scene.add(sky, sun);

  const geo = {}, G = (k, f) => geo[k] ??= f();
  const add = (p, g, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(g, mat[m]); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const box = (p, m, w, h, d, x, y, z, rx, rz) => add(p, G(`b${w},${h},${d}`, () => new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * .18)), m, x, y, z, rx, rz);
  const cyl = (p, m, a, b, h, x, y, z, rx, rz) => add(p, G(`c${a},${b},${h}`, () => new THREE.CylinderGeometry(a, b, h, 24)), m, x, y, z, rx, rz);
  const ball = (p, m, r, x, y, z) => add(p, G(`s${r}`, () => new THREE.SphereGeometry(r, 20, 14)), m, x, y, z);
  const ring = (p, m, r, t, x, y, z) => add(p, G(`t${r},${t}`, () => new THREE.TorusGeometry(r, t, 10, 28)), m, x, y, z);
  // What sits on top of each machine
  const PROPS = {
    lens: g => { ring(g, 'trim', .42, .09, 0, .75, 0); box(g, 'trim', .14, .6, .14, .42, .28, 0, 0, .7); },
    bulb: g => { ball(g, 'crate', .42, 0, .75, 0); cyl(g, 'trim', .2, .16, .3, 0, .22, 0); },
    flask: g => { cyl(g, 'crate', .16, .55, .7, 0, .36, 0); cyl(g, 'body', .15, .15, .45, 0, .9, 0); cyl(g, 'trim', .2, .2, .08, 0, 1.13, 0); },
    check: g => { box(g, 'body', .95, 1.1, .12, 0, .6, 0); box(g, 'trim', .14, .36, .12, -.2, .5, .1, 0, .75); box(g, 'trim', .14, .66, .12, .13, .6, .1, 0, -.7); },
    shop: g => { box(g, 'body', 1.2, .65, .7, 0, .33, 0); for (let i = 0; i < 4; i++) box(g, i % 2 ? 'body' : 'jam', .33, .1, .8, -.5 + i * .333, .74, .12, .3); box(g, 'trim', .28, .42, .08, .25, .22, .36); },
    doc: g => { box(g, 'body', .8, 1.05, .1, 0, .56, 0); for (let i = 0; i < 4; i++) box(g, 'trim', .5, .06, .04, 0, .85 - i * .18, .07); },
    cart: g => { box(g, 'crate', .95, .5, .6, 0, .55, 0); for (const x of [-.3, .3]) cyl(g, 'trim', .13, .13, .7, x, .16, 0, Math.PI / 2); box(g, 'trim', .08, .6, .08, .58, .8, 0, 0, -.5); },
    coin: g => { for (let i = 0; i < 4; i++) cyl(g, 'crate', .4, .4, .13, -.25, .1 + i * .16, 0); for (let i = 0; i < 2; i++) cyl(g, 'crate', .4, .4, .13, .5, .1 + i * .16, .1); },
    chart: g => { [.4, .7, .55, 1].forEach((h, i) => box(g, i === 3 ? 'crate' : 'trim', .22, h, .22, -.45 + i * .3, h / 2, 0)); },
    gear: g => { cyl(g, 'trim', .42, .42, .2, 0, .62, 0, Math.PI / 2); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; box(g, 'trim', .17, .17, .2, Math.cos(a) * .47, .62 + Math.sin(a) * .47, 0, 0, a); } cyl(g, 'crate', .15, .15, .26, 0, .62, 0, Math.PI / 2); },
    truck: g => { box(g, 'crate', .9, .65, .6, -.2, .55, 0); box(g, 'body', .42, .46, .56, .5, .45, 0); for (const x of [-.4, .45]) cyl(g, 'trim', .15, .15, .66, x, .15, 0, Math.PI / 2); },
    box: g => { box(g, 'crate', .85, .7, .7, 0, .36, 0); box(g, 'body', .16, .72, .72, 0, .36, 0); },
    headset: g => { ring(g, 'trim', .42, .07, 0, .62, 0); for (const x of [-.42, .42]) box(g, 'crate', .2, .36, .28, x, .5, 0); },
    person: g => { cyl(g, 'crate', .16, .36, .6, 0, .3, 0); ball(g, 'crate', .24, 0, .82, 0); },
  };
  const person = (p, x, z) => { cyl(p, 'person', .13, .23, .62, x, .37, z); ball(p, 'person', .17, x, .88, z); };
  const robot = () => { const g = new THREE.Group(); box(g, 'ai', .72, .72, .55, 0, .56, 0); box(g, 'ai', .82, .56, .6, 0, 1.24, 0); box(g, 'body', .6, .32, .08, 0, 1.24, .29); for (const x of [-.15, .15]) ball(g, 'trim', .065, x, 1.24, .345); cyl(g, 'ai', .035, .035, .24, 0, 1.62, 0); ball(g, 'ai', .09, 0, 1.78, 0); return g; };

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({opacity: .2})); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const st = {}, hits = [], tags = [], lines = FLOWS.map(() => { const g = new THREE.Group(); scene.add(g); return g; }), web = new THREE.Group(); scene.add(web);
  const tag = (text, cls, pos, flow) => { const e = document.createElement('span'); e.textContent = text; e.className = cls; labels.append(e); tags.push({e, pos, flow, stage: cls !== 'fl'}); return e; };
  FLOWS.forEach((f, i) => {
    const z = ROW[f.id]; box(lines[i], 'belt', 27.4, .3, 1.3, 0, .15, z + 1);
    tag(f.name, 'fl', new THREE.Vector3(-13.9, .4, z + .2), i);
    f.stages.forEach((s, j) => {
      const g = new THREE.Group(); g.position.set(X[j], 0, z); lines[i].add(g);
      const pad = box(g, 'pad', 4.4, .12, 4.3, 0, .05, 0), prop = new THREE.Group(), n = Math.min(4, Math.max(1, Math.round(Math.sqrt(s.staff) / 2.6)));
      box(g, 'body', 1.9, 1.15, 1.1, -.25, .62, -.75); box(g, 'trim', 1.92, .12, 1.12, -.25, 1.15, -.75);
      prop.position.set(-.25, 1.22, -.75); PROPS[s.prop](prop); g.add(prop);
      for (let k = 0; k < n; k++) person(g, -1.75 + (k > 1 ? .1 : 0) + (k % 2) * -.05, -1.5 + k * .48);
      const bot = robot(); bot.position.set(1.45, .1, -.75); bot.visible = false; g.add(bot);
      const hit = new THREE.Mesh(G('hit', () => new THREE.BoxGeometry(4.8, 3, 4.4)), new THREE.MeshBasicMaterial({visible: false})); hit.position.y = 1.4; hit.userData = s.id; g.add(hit); hits.push(hit);
      st[s.id] = {s, pad, bot, x: X[j], z}; tag(s.name, j % 2 ? 'st odd' : 'st', new THREE.Vector3(X[j], .1, z + 2.5), i);
    });
  });
  // Arcs that join the value chains
  const arcs = LINKS.map(([a, b]) => {
    const p = st[a], q = st[b], A = new THREE.Vector3(p.x + .6, 1.5, p.z), B = new THREE.Vector3(q.x + .4, 1.8, q.z), mid = A.clone().lerp(B, .5); mid.y += 2 + A.distanceTo(B) * .14;
    const c = new THREE.QuadraticBezierCurve3(A, mid, B), t = new THREE.Mesh(new THREE.TubeGeometry(c, 40, .045, 6), mat.trim); web.add(t);
    return {c, dots: Array.from({length: 5}, () => ball(web, 'crate', .15, 0, 0, 0))};
  });
  const crates = new THREE.InstancedMesh(new RoundedBoxGeometry(.72, .72, .72, 2, .1), mat.crate, 500); crates.castShadow = crates.receiveShadow = true; crates.frustumCulled = false; scene.add(crates);

  let data = null, month = 0, focus = null, W = 1, H = 1, seen = true, time = 0, dirty = true;
  const goal = {pos: new THREE.Vector3(), at: new THREE.Vector3(), go: 1}, M4 = new THREE.Matrix4();
  const shown = f => focus === null || focus === f; // a chosen line is shown by itself
  function frame(now) {
    lines.forEach((g, i) => g.visible = shown(i)); web.visible = focus === null; // move the camera so the chosen line, or everything, fits
    const tan = Math.tan(cam.fov * Math.PI / 360), one = focus !== null, z = one ? ROW[FLOWS[focus].id] : 1;
    const wide = one ? 28 : canvas.clientWidth < 600 ? 40 : 37, tall = one ? 8 : 27, d = Math.max(wide / 2 / (tan * cam.aspect), tall / 2 / tan) + (one ? 3 : 4), up = one ? .72 : .85;
    goal.at.set(one ? 0 : canvas.clientWidth < 600 ? -3.4 : -.8, one ? .6 : 0, z); goal.pos.set(goal.at.x, Math.sin(up) * d, z + Math.cos(up) * d); goal.go = 0;
    if (now || calm) { cam.position.copy(goal.pos); orbit.target.copy(goal.at); goal.go = 1; } dirty = true;
  }
  function size() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h || w === W && h === H) return; W = w; H = h; R.setPixelRatio(Math.min(2, devicePixelRatio)); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); frame(true); }
  const load = (s, m) => { // over 1 means more work than the stage can handle
    const x = data.res.w.M[m], k = data.res.w.st[s.id].k[m], id = FLOWS[s.flow].id;
    return id === 'service' || id === 'hire' ? 1 / k : x.demand / (k * data.A.revenue / 12);
  };
  function state() {
    if (!data) return; const m = Math.min(data.res.N - 1, Math.floor(month)), wait = Array(5).fill(0);
    data.res.w.jobs.forEach(j => { for (let s = j.from; s < 5; s++) if (month < j.start[s] && month >= (s > j.from ? j.end[s - 1] : j.born)) wait[s]++; });
    for (const s of STAGES) {
      const o = st[s.id], t = month - (data.plan.on[s.id] ?? 1e9); o.queue = s.flow === 0 ? wait[s.pos] : Math.min(9, Math.max(0, Math.ceil((load(s, m) - 1) * 60)));
      o.bot.visible = t >= 0; o.bot.scale.setScalar(t < SETUP ? .6 : 1); o.pad.material = o.queue ? mat.jam : mat.pad;
    }
    dirty = true;
  }
  function draw() {
    let n = 0; const put = (x, y, z) => { if (n < 500) crates.setMatrixAt(n++, M4.makeTranslation(x, y, z)); };
    if (data) {
      const q = Array(5).fill(0);
      if (shown(0)) for (const j of data.res.w.jobs) for (let s = j.from; s < 5; s++) {
        if (month < (s > j.from ? j.end[s - 1] : j.born)) break;
        if (month < j.start[s]) { q[s]++; break; }
        if (month < j.end[s]) { put(X[s] - 1.7 + 3.4 * (month - j.start[s]) / (j.end[s] - j.start[s]), .67, ROW.idea + 1); break; }
      }
      for (const f of FLOWS.slice(1)) if (shown(FLOWS.indexOf(f))) for (let i = 0; i < 11; i++) put(-13.2 + (i * 2.45 + time * 1.1) % 26.9, .67, ROW[f.id] + 1);
      for (const s of STAGES) if (shown(s.flow)) { const o = st[s.id]; for (let k = 0; k < Math.min(9, o.queue); k++) put(o.x - 2.6 + (k % 3) * .8 - (s.pos ? 0 : -.4), .47 + Math.floor(k / 3) * .74, o.z + 2.15); if (o.bot.visible && !calm) o.bot.position.y = .1 + Math.abs(Math.sin(time * 2.2 + o.x)) * .09; }
    }
    crates.count = n; crates.instanceMatrix.needsUpdate = true;
    for (const a of arcs) a.dots.forEach((d, i) => a.c.getPoint((i / 5 + time * .07) % 1, d.position));
    R.render(scene, cam);
    const v = new THREE.Vector3();
    for (const t of tags) { const show = t.stage ? focus === t.flow : focus === null; t.e.hidden = !show; if (show) { v.copy(t.pos).project(cam); const x = (v.x + 1) / 2 * W, half = t.stage ? t.e.offsetWidth / 2 : 0; t.e.style.transform = `translate(${Math.min(W - half, Math.max(half, x)).toFixed(1)}px,${((1 - v.y) / 2 * H).toFixed(1)}px)`; } }
  }
  let was = 0;
  function tick(now) {
    requestAnimationFrame(tick); const dt = Math.min(.05, (now - was) / 1000); was = now; if (!seen || document.hidden) return; size();
    if (!calm) time += dt;
    if (goal.go < 1) { goal.go = Math.min(1, goal.go + dt * 1.6); const e = 1 - (1 - goal.go) ** 3; cam.position.lerp(goal.pos, e); orbit.target.lerp(goal.at, e); }
    orbit.update(); if (!calm || dirty) { dirty = false; draw(); }
  }
  orbit.addEventListener('change', () => dirty = true); orbit.addEventListener('start', () => goal.go = 1);
  new IntersectionObserver(e => seen = e[0].isIntersecting).observe(canvas);
  const ray = new THREE.Raycaster();
  function stageAt(cx, cy) { const b = canvas.getBoundingClientRect(); if (cx < b.left || cx > b.right || cy < b.top || cy > b.bottom) return null; ray.setFromCamera(new THREE.Vector2((cx - b.left) / b.width * 2 - 1, 1 - (cy - b.top) / b.height * 2), cam); return ray.intersectObjects(hits.filter(h => h.parent.parent.visible))[0]?.object.userData ?? null; }
  let down = null;
  canvas.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
  canvas.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) { const s = stageAt(e.clientX, e.clientY); if (s) onPick(s); } down = null; });
  requestAnimationFrame(tick);
  return {
    stageAt, set(plan, res, A) { data = {plan, res, A}; state(); }, month(m) { month = m; state(); }, focus(f) { focus = f; frame(); },
    theme(name) { const c = LOOK[name]; for (const k in mat) mat[k].color.set(c[k]); scene.background = new THREE.Color(c.floor); scene.fog = new THREE.Fog(c.floor, 90, 190); sun.intensity = c.sun; sky.intensity = c.sky; dirty = true; },
    queue: id => st[id].queue,
  };
}
