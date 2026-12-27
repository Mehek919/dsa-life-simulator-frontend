import * as THREE from 'three';
import { loadLook, makeAvatarKit } from './avatarKit';

// The Code-o-Matic: the 3D stage on the mission screen (CinematicProblemSolver.jsx).
// The player's code powers a cartoon machine and every test is a customer order.
//   right answer  a gift box lands on the cart          wrong answer  something silly flies out and bonks Laura
//   crash         the machine explodes, slime for all  too slow      a snail crawls out
//   nothing back  an empty box with a moth              runner down   the plug falls out
// It only shows what the tests really said. It never decides a result.

// Same skin and hair colour as her portrait (Person in ArrivalScenes.jsx)
const LAURA_LOOK = { hair: 'bun', hairColor: '#6b4a2b', top: 'jacket', topColor: '#8d6be0', skin: '#c68863', build: 'slim', face: 'lashes', bottom: 'pants', bottomColor: '#2b2f45' };
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const outBack = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
const inOut = (k) => (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2);

const SAY = {
  duck: ['That is not {want}. That is a duck.', 'The customer ordered {want}. You sent a duck.', 'Quack. Wrong answer.'],
  toaster: ['They asked for {want}. This makes toast.', 'Nice toaster. Wrong answer.'],
  fish: ['Why is it wet?', 'They ordered {want}. This has gills.'],
  cactus: ['Ouch. Not {want}. Also, ouch.', 'Who ordered a cactus? Nobody. Exactly.'],
  banana: ['A banana. Bold choice. Still wrong.', 'I will slip on this later, I just know it.'],
  cone: ['A traffic cone. Your logic has roadworks.', 'Not {want}. But safe.'],
  close: ['Off by one. The oldest joke in programming.', 'So close! Off by exactly one.'],
  empty: ['An empty box. Did you forget to return something?', 'Nothing in here. Except a moth.'],
  slow: ['I aged a year. We need a faster idea.', 'The snail arrived before your answer.'],
  crash: ['I had just washed this jacket.', 'Is this slime? Why is there slime?', 'The machine says the error is on your side.'],
  again: ['Still on fire.', 'It is cooked. Literally.', 'At least it is warm in here.'],
  offline: ['Somebody pulled the plug. This one is not your fault.'],
  streak: ['Three in a row! Look at you.', 'Okay, now you are showing off.', 'The customers are crying. Happy crying.'],
  start: ['Orders are in. Try not to blow anything up.', 'Customers are waiting. No pressure.', 'Here we go. I am standing far away this time.'],
  win: ['Every order was right. I am telling my mother.', 'Ship it before it changes its mind!', 'No explosions. I am almost disappointed.'],
  nearly: ['Almost all of them. One more look at the odd one out.', 'So close. The last bug is hiding.'],
  some: ['Some happy customers. Some ducks. We can fix this.', 'A few of them want a refund. Let us find out why.'],
  none: ['No right orders. On the bright side, very consistent.', 'We now own a zoo. Let us look at the first order.'],
  poke: ['Hey! I am an interviewer, not a button.', 'Do that again and I ask about red black trees.', 'I felt that.', 'My coffee! Careful.'],
  pokeDuck: ['Quack. Explain your code to me, line by line.', 'Quack. What does your loop do on the last step?', 'Quack. What if the input is empty?'],
  pokeCat: ['Prrrr.', 'Meow. I sat on your keyboard. You are welcome.', 'I have reviewed your code. I knocked it off the table.'],
  pokeBox: ['Please do not hit the machine.', 'I run whatever you write. Sadly.'],
  pokeYou: ['That is me. I look great.', 'Focus. Type. Panic later.'],
};
const JUNK = ['duck', 'toaster', 'fish', 'cactus', 'banana', 'cone'];

// ─── Sound: small synth effects, no files to download ─────────────────────────
function makeSound() {
  let ctx = null, out = null, on = true;
  const ready = () => {
    if (!on) return false;
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.connect(ctx.destination); } catch (e) { on = false; return false; } }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    out.gain.value = window.speechSynthesis?.speaking ? 0.12 : 0.34; // stay below Laura's voice
    return ctx.state === 'running' || ctx.state === 'suspended';
  };
  const tone = (from, to, len, type = 'sine', vol = 0.5, wait = 0) => {
    const t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  };
  const noise = (len, freq, vol = 0.6, wait = 0) => {
    const t = ctx.currentTime + wait, b = ctx.createBuffer(1, Math.ceil(len * ctx.sampleRate), ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(60, t + len); g.gain.value = vol;
    s.connect(f).connect(g).connect(out); s.start(t);
  };
  const FX = {
    ding: (n = 0) => { const f = 523 * 2 ** (Math.min(n, 12) / 12); tone(f, f, 0.25, 'triangle', 0.5); tone(f * 1.5, f * 1.5, 0.35, 'sine', 0.4, 0.07); },
    chug: () => { tone(90, 60, 0.09, 'square', 0.16); noise(0.05, 700, 0.12); },
    pop: () => { tone(260, 760, 0.1, 'sine', 0.5); },
    bonk: () => { tone(420, 130, 0.16, 'triangle', 0.8); noise(0.05, 1800, 0.3); },
    boing: () => { tone(160, 520, 0.12, 'sine', 0.5); tone(520, 200, 0.2, 'sine', 0.4, 0.12); },
    boom: () => { noise(0.9, 1400, 1); tone(120, 32, 0.6, 'sine', 0.9); },
    fizz: () => noise(0.3, 900, 0.3),
    quack: () => { tone(620, 380, 0.09, 'sawtooth', 0.28); tone(560, 330, 0.13, 'sawtooth', 0.28, 0.12); },
    meow: () => { tone(520, 860, 0.16, 'triangle', 0.35); tone(860, 460, 0.28, 'triangle', 0.35, 0.16); },
    honk: () => { tone(196, 190, 0.22, 'sawtooth', 0.3); tone(247, 240, 0.22, 'sawtooth', 0.25); },
    slide: () => tone(700, 120, 0.7, 'sine', 0.4),
    sad: () => [392, 370, 349, 294].forEach((f, i) => tone(f, i === 3 ? f * 0.94 : f, i === 3 ? 0.6 : 0.2, 'triangle', 0.4, i * 0.2)),
    win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, f, i === 5 ? 0.6 : 0.16, 'triangle', 0.45, i * 0.12)),
  };
  return {
    play(name, arg) { try { if (ready()) FX[name](arg); } catch (e) { /* sound is a bonus */ } },
    set(v) { on = v; if (!v && ctx) ctx.suspend().catch(() => {}); },
    close() { if (ctx) ctx.close().catch(() => {}); ctx = null; on = false; },
  };
}

export default function mountMission(host, { uid, userData, accent = '#35c4e6', sound = true }) {
  const CALM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SLOW = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || window.matchMedia('(pointer: coarse)').matches;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' }); } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, SLOW ? 1.25 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = !SLOW; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'ms-canvas'; host.appendChild(renderer.domElement);
  const overlay = document.createElement('div'); overlay.className = 'ms-over'; overlay.setAttribute('aria-hidden', 'true'); host.appendChild(overlay);
  const hud = document.createElement('div'); hud.className = 'ms-hud'; overlay.appendChild(hud);
  const caption = document.createElement('div'); caption.className = 'ms-cap'; overlay.appendChild(caption);
  const sfx = makeSound(); sfx.set(sound);

  const scene = new THREE.Scene(); scene.background = new THREE.Color('#141a33'); scene.fog = new THREE.Fog('#141a33', 26, 60);
  const cam = new THREE.PerspectiveCamera(30, 2, 0.1, 120);
  const hemi = new THREE.HemisphereLight('#cfdcff', '#3a2f55', 1.5); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0d8', 2.4); sun.position.set(-4, 9, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -4, near: 1, far: 26 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03; scene.add(sun);
  const glow = new THREE.PointLight(accent, 14, 9); glow.position.set(0, 3.2, 2); scene.add(glow);

  // ── Building blocks ──
  const ramp = new THREE.DataTexture(new Uint8Array([120, 195, 255]), 3, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  const mats = {};
  const mat = (c) => (mats[c] = mats[c] || new THREE.MeshToonMaterial({ color: c, gradientMap: ramp }));
  const lit = (c) => (mats[`!${c}`] = mats[`!${c}`] || new THREE.MeshBasicMaterial({ color: c }));
  const put = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };
  const box = (w, h, d, r = 0.08) => {
    const a = w / 2 - r, b = h / 2 - r, s = new THREE.Shape();
    s.moveTo(-a, -b - r); s.lineTo(a, -b - r); s.quadraticCurveTo(a + r, -b - r, a + r, -b); s.lineTo(a + r, b); s.quadraticCurveTo(a + r, b + r, a, b + r); s.lineTo(-a, b + r); s.quadraticCurveTo(-a - r, b + r, -a - r, b); s.lineTo(-a - r, -b); s.quadraticCurveTo(-a - r, -b - r, -a, -b - r);
    const bev = Math.min(r, d / 4), g = new THREE.ExtrudeGeometry(s, { depth: d - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: 0.0001, bevelSegments: 2, curveSegments: 5 });
    g.translate(0, 0, -d / 2 + bev); return g;
  };
  const cyl = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n);
  const ball = (r, n = 18) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7));
  const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const g = c.getContext('2d'); draw(g); return { t, redraw(d) { d(g); t.needsUpdate = true; } }; };

  // ── The room ──
  const floor = put(scene, new THREE.PlaneGeometry(80, 60), '#2c3157', 0, 0, 0); floor.rotation.x = -Math.PI / 2; floor.castShadow = false;
  const wall = put(scene, new THREE.PlaneGeometry(80, 40), '#232a50', 0, 18, -3.2); wall.castShadow = false;
  put(scene, new THREE.BoxGeometry(80, 0.24, 0.12), '#3b4478', 0, 0.12, -3.1);
  const rug = put(scene, cyl(3.4, 3.4, 0.04, 48), '#3c3f78', 0, 0.02, 0.6); rug.scale.z = 0.62; rug.castShadow = false;
  const rug2 = put(scene, cyl(2.9, 2.9, 0.05, 48), '#4a4d8e', 0, 0.025, 0.6); rug2.scale.z = 0.6; rug2.castShadow = false;
  const night = canvasTex(512, 320, (g) => {
    const s = g.createLinearGradient(0, 0, 0, 320); s.addColorStop(0, '#2b2a7a'); s.addColorStop(0.6, '#8a4a9e'); s.addColorStop(1, '#ff9a6b'); g.fillStyle = s; g.fillRect(0, 0, 512, 320);
    g.fillStyle = '#fff3d0'; g.beginPath(); g.arc(400, 74, 28, 0, 7); g.fill(); for (let i = 0; i < 40; i += 1) g.fillRect(rnd(0, 512), rnd(0, 130), 2, 2);
    for (let i = 0; i < 15; i += 1) { const w = rnd(26, 52), h = rnd(70, 180), x = i * 36 - 10; g.fillStyle = i % 2 ? '#1d1c44' : '#272555'; g.fillRect(x, 320 - h, w, h); g.fillStyle = '#ffd36a'; for (let a = 0; a < 12; a += 1) if (Math.random() > 0.4) g.fillRect(x + 6 + (a % 3) * 12, 320 - h + 10 + Math.floor(a / 3) * 18, 5, 8); }
  });
  [-3.7, 3.7].forEach((x) => {
    put(scene, box(2.7, 1.9, 0.14, 0.1), '#545ea0', x, 2.95, -3.08);
    const pane = put(scene, new THREE.PlaneGeometry(2.4, 1.6), new THREE.MeshBasicMaterial({ map: night.t }), x, 2.95, -2.99); pane.castShadow = false;
    put(scene, new THREE.BoxGeometry(0.07, 1.6, 0.05), '#545ea0', x, 2.95, -2.96); put(scene, box(2.9, 0.12, 0.34, 0.04), '#6a74ba', x, 1.98, -2.95);
  });
  const signFace = (days, color) => (g) => {
    g.fillStyle = '#10142a'; g.fillRect(0, 0, 640, 160); g.strokeStyle = color; g.lineWidth = 8; g.strokeRect(8, 8, 624, 144);
    g.fillStyle = '#eef1f8'; g.font = '800 36px Figtree, system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillText('DAYS WITHOUT A BUG', 34, 82, 440);
    g.fillStyle = color; g.font = '800 104px Figtree, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(String(days), 570, 86); g.textAlign = 'left';
  };
  const sign = canvasTex(640, 160, signFace(0, '#ff6b6b'));
  const board = put(scene, new THREE.PlaneGeometry(3.3, 0.82), new THREE.MeshBasicMaterial({ map: sign.t }), 0, 4.2, -2.98); board.castShadow = false;
  [-6.4, 6.4].forEach((x, i) => { put(scene, cyl(0.34, 0.26, 0.6), '#c76b4a', x, 0.3, -1.8); for (let k = 0; k < 6; k += 1) { const l = put(scene, new THREE.ConeGeometry(0.16, 1.2, 6), k % 2 ? '#3aa06a' : '#4cc283', x + Math.cos(k) * 0.16, 1.05, -1.8 + Math.sin(k) * 0.16); l.rotation.set(Math.sin(k + i) * 0.45, 0, Math.cos(k + i) * 0.45); } });

  // ── The machine ──
  const machine = new THREE.Group(); machine.position.set(0, 0, -0.7); scene.add(machine);
  [-0.85, 0.85].forEach((x) => [-0.5, 0.5].forEach((z) => put(machine, cyl(0.14, 0.18, 0.3), '#2a3158', x, 0.15, z)));
  const body = new THREE.Group(); body.position.y = 0.3; machine.add(body); // squashes and stretches from its feet
  put(body, box(2.3, 2.0, 1.5, 0.28), accent, 0, 1.0, 0);
  put(body, box(2.42, 0.2, 1.62, 0.09), '#eef1f8', 0, 0.42, 0);
  const faceTex = canvasTex(320, 200, () => {});
  put(body, box(1.66, 1.04, 0.1, 0.16), '#10142a', 0, 1.24, 0.76);
  const face = put(body, new THREE.PlaneGeometry(1.5, 0.92), new THREE.MeshBasicMaterial({ map: faceTex.t, toneMapped: false }), 0, 1.24, 0.835); face.castShadow = false;
  put(body, cyl(0.62, 0.3, 0.5, 24), '#f2c14e', -0.35, 2.22, 0); put(body, cyl(0.7, 0.62, 0.1, 24), '#ffd97a', -0.35, 2.5, 0);
  const bulb = put(body, ball(0.15), new THREE.MeshBasicMaterial({ color: '#3ddc97' }), 0.72, 2.16, 0); put(body, cyl(0.17, 0.2, 0.12), '#2a3158', 0.72, 2.02, 0);
  const cog = new THREE.Group(); cog.position.set(1.02, 0.42, 0.88); cog.scale.setScalar(0.8); body.add(cog);
  const cogDisc = put(cog, cyl(0.2, 0.2, 0.1, 16), '#ff8f5a'); cogDisc.rotation.x = Math.PI / 2; for (let i = 0; i < 8; i += 1) { const a = i / 8 * Math.PI * 2; put(cog, new THREE.BoxGeometry(0.1, 0.1, 0.1), '#ff8f5a', Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0).rotation.z = a; }
  const chute = put(body, cyl(0.3, 0.42, 0.62, 20), '#f2c14e', 1.36, 0.86, 0.1); chute.rotation.z = -1.25;
  put(body, box(0.24, 0.8, 0.9, 0.08), '#2a3158', -1.18, 0.86, 0);
  // Belt that brings the orders
  put(scene, box(3.6, 0.16, 0.8, 0.07), '#2a3158', -3.05, 0.86, -0.7); [-4.4, -3.1, -1.8].forEach((x) => put(scene, cyl(0.07, 0.07, 0.8, 10), '#545ea0', x, 0.4, -0.7));
  const slats = Array.from({ length: 9 }, (_, i) => put(scene, new THREE.BoxGeometry(0.06, 0.03, 0.7), '#6a74ba', -4.7 + i * 0.4, 0.955, -0.7));
  const plug = new THREE.Group(); put(plug, box(0.24, 0.2, 0.2, 0.05), '#eef1f8'); [-0.05, 0.05].forEach((z) => put(plug, new THREE.BoxGeometry(0.12, 0.03, 0.03), '#f2c14e', 0.17, 0, z)); plug.position.set(1.5, 0.12, 0.9); plug.visible = false; scene.add(plug);

  let mood = '', moodUntil = 0;
  function setMood(m, secs = 0) {
    moodUntil = secs ? t + secs : 0; if (m === mood) return; mood = m;
    faceTex.redraw((g) => {
      const c = { happy: '#3ddc97', love: '#ff7fb0', chew: '#8fe3ff', sick: '#f2c14e', dead: '#ff6b6b', off: '#4b5870', idle: '#8fe3ff', blink: '#8fe3ff', smug: '#f2c14e' }[m];
      g.fillStyle = '#0a0e1c'; g.fillRect(0, 0, 320, 200); g.strokeStyle = g.fillStyle = c; g.lineWidth = 15; g.lineCap = 'round'; g.lineJoin = 'round';
      const line = (...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }, arc = (x, y, r, a, b) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
      [94, 226].forEach((x, i) => {
        if (m === 'dead') { line([x - 22, 52], [x + 22, 96]); line([x + 22, 52], [x - 22, 96]); }
        else if (m === 'happy') arc(x, 88, 26, Math.PI, 0);
        else if (m === 'love') { g.beginPath(); g.moveTo(x, 104); g.bezierCurveTo(x - 58, 62, x - 24, 36, x, 60); g.bezierCurveTo(x + 24, 36, x + 58, 62, x, 104); g.fill(); }
        else if (m === 'sick') { g.beginPath(); for (let a = 0; a < 13; a += 0.3) g.lineTo(x + Math.cos(a) * a * 2.1, 74 + Math.sin(a) * a * 2.1); g.lineWidth = 8; g.stroke(); g.lineWidth = 15; }
        else if (m === 'blink' || m === 'off') line([x - 22, 78], [x + 22, 78]);
        else if (m === 'chew') { line([x - 22, i ? 88 : 64], [x + 22, i ? 64 : 88]); }
        else { g.beginPath(); g.ellipse(x, 76, 18, 27, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 6, 65, 7, 0, 7); g.fill(); g.fillStyle = c; }
      });
      if (m === 'happy' || m === 'love') arc(160, 118, 36, 0.25, Math.PI - 0.25);
      else if (m === 'chew') line([112, 146], [136, 134], [160, 148], [184, 134], [208, 146]);
      else if (m === 'sick' || m === 'dead') arc(160, 172, 32, Math.PI + 0.4, -0.4);
      else if (m !== 'off') arc(160, 118, 26, 0.6, Math.PI - 0.6);
    });
    bulb.material.color.set({ dead: '#ff4d4d', sick: '#f2c14e', off: '#333a55', chew: '#8fe3ff' }[m] || '#3ddc97');
  }

  // ── People ──
  const kit = makeAvatarKit();
  const person = (look, acc, x, z, ry) => {
    const a = kit.build(look, acc); a.root.position.set(x, 0, z); a.root.rotation.y = ry; scene.add(a.root); a.root.traverse((o) => { if (o.isMesh && !o.material.userData.keep) o.castShadow = true; });
    const skins = []; a.root.traverse((o) => { if (o.isMesh && o.material.color && !o.material.userData.keep && !skins.some((s) => s.m === o.material)) skins.push({ m: o.material, c: o.material.color.clone() }); });
    return { a, x, z, ry, skins, hit: 0, slime: 0, cheer: 0, palm: 0, jump: 0, sip: 0 };
  };
  const look = loadLook(uid, userData);
  const you = person(look, look.acc, -3.1, 0.55, 0.5), laura = person(LAURA_LOOK, 'glasses', 3.75, 0.2, -0.45);
  const mug = new THREE.Group(); put(mug, cyl(0.1, 0.085, 0.2), '#ffffff'); const handle = put(mug, new THREE.TorusGeometry(0.06, 0.02, 8, 14), '#ffffff', 0.12, 0, 0); handle.castShadow = false; mug.position.set(0, -0.54, 0.14); mug.rotation.x = 0.35; laura.a.armR.add(mug);
  // Desk, laptop and the rubber duck
  const desk = new THREE.Group(); desk.position.set(-2.75, 0, 1.35); desk.rotation.y = 0.35; scene.add(desk);
  put(desk, box(1.75, 0.1, 0.8, 0.04), '#d99a5b', 0, 0.78, 0); [-0.74, 0.74].forEach((x) => put(desk, box(0.1, 0.74, 0.66, 0.03), '#b87b43', x, 0.37, 0));
  put(desk, box(0.62, 0.03, 0.42, 0.015), '#c6cede', -0.1, 0.85, -0.04); const lid = put(desk, box(0.62, 0.42, 0.03, 0.04), '#dfe5f1', -0.1, 1.06, 0.2); lid.rotation.x = 0.18; put(desk, new THREE.CircleGeometry(0.06, 16), lit(accent), -0.1, 1.06, 0.222).rotation.x = 0.18;
  // Cart for the finished orders
  const cart = new THREE.Group(); cart.position.set(2.45, 0, 0.75); scene.add(cart);
  put(cart, box(1.35, 0.1, 0.9, 0.04), '#ff8f5a', 0, 0.34, 0); [-0.48, 0.48].forEach((x) => [-0.34, 0.34].forEach((z) => { const w = put(cart, cyl(0.14, 0.14, 0.08, 16), '#2a3158', x, 0.15, z); w.rotation.x = Math.PI / 2; }));
  put(cart, cyl(0.03, 0.03, 0.8, 8), '#eef1f8', 0.72, 0.72, 0).rotation.z = -0.3;

  // ── Silly things ──
  const make = {
    duck() { const g = new THREE.Group(); put(g, ball(0.24), '#ffd23e').scale.set(1.15, 0.85, 1); put(g, ball(0.16), '#ffd23e', 0.14, 0.25, 0); const b = put(g, new THREE.ConeGeometry(0.075, 0.16, 8), '#ff8f3a', 0.32, 0.23, 0); b.rotation.z = -Math.PI / 2; [-0.09, 0.09].forEach((z) => put(g, ball(0.026, 8), lit('#10142a'), 0.25, 0.3, z)); const tl = put(g, new THREE.ConeGeometry(0.09, 0.18, 8), '#ffd23e', -0.27, 0.08, 0); tl.rotation.z = 0.9; return g; },
    toaster() { const g = new THREE.Group(); put(g, box(0.58, 0.38, 0.34, 0.1), '#d5dcea'); [-0.07, 0.07].forEach((z) => put(g, box(0.34, 0.24, 0.05, 0.05), '#d99a5b', 0, 0.24, z)); put(g, box(0.06, 0.12, 0.08, 0.02), '#ff6b6b', 0.32, 0.02, 0); return g; },
    fish() { const g = new THREE.Group(); put(g, ball(0.24), '#5fb7ff').scale.set(1.45, 0.85, 0.5); const tl = put(g, new THREE.ConeGeometry(0.2, 0.26, 4), '#3a8fe0', -0.42, 0, 0); tl.rotation.z = -Math.PI / 2; tl.scale.z = 0.35; [-0.1, 0.1].forEach((z) => { put(g, ball(0.055, 10), '#ffffff', 0.2, 0.06, z); put(g, ball(0.03, 8), lit('#10142a'), 0.235, 0.06, z * 1.3); }); return g; },
    cactus() { const g = new THREE.Group(); put(g, cyl(0.19, 0.14, 0.24), '#d9774a', 0, -0.16, 0); put(g, new THREE.CapsuleGeometry(0.13, 0.34, 4, 12), '#3fb56f', 0, 0.2, 0); const l = put(g, new THREE.CapsuleGeometry(0.06, 0.13, 4, 8), '#3fb56f', 0.2, 0.24, 0); l.rotation.z = -0.7; const r = put(g, new THREE.CapsuleGeometry(0.06, 0.13, 4, 8), '#3fb56f', -0.2, 0.14, 0); r.rotation.z = 0.7; put(g, ball(0.07, 8), '#ff7fb0', 0, 0.53, 0); return g; },
    banana() { const g = new THREE.Group(); const b = put(g, new THREE.TorusGeometry(0.28, 0.09, 10, 18, 2.2), '#ffe04a', 0, -0.16, 0); b.rotation.z = 0.45; put(g, ball(0.075, 8), '#7a5a22', 0.28 * Math.cos(0.45), -0.16 + 0.28 * Math.sin(0.45), 0); put(g, ball(0.075, 8), '#7a5a22', 0.28 * Math.cos(2.65), -0.16 + 0.28 * Math.sin(2.65), 0); return g; },
    cone() { const g = new THREE.Group(); put(g, box(0.5, 0.07, 0.5, 0.03), '#ff7a2f', 0, -0.24, 0); put(g, new THREE.ConeGeometry(0.19, 0.56, 18), '#ff7a2f', 0, 0.06, 0); put(g, cyl(0.1, 0.13, 0.11, 18), '#ffffff', 0, 0.06, 0); return g; },
    gift(gold) { const g = new THREE.Group(); put(g, box(0.4, 0.34, 0.4, 0.04), gold ? '#f2c14e' : '#3ddc97'); put(g, box(0.09, 0.36, 0.42, 0.01), '#ffffff'); put(g, box(0.42, 0.36, 0.09, 0.01), '#ffffff'); [-1, 1].forEach((s) => { const b = put(g, new THREE.TorusGeometry(0.06, 0.022, 8, 12), '#ffffff', s * 0.065, 0.22, 0); b.rotation.z = s * 0.5; }); return g; },
    crate() { const g = new THREE.Group(); put(g, box(0.5, 0.44, 0.5, 0.04), '#c98f55'); put(g, box(0.52, 0.09, 0.52, 0.02), '#a06f3c'); return g; },
    empty() { const g = new THREE.Group(); [[0, 0.2, 0.4, 0.04], [0, -0.2, 0.4, 0.04], [0.2, 0, 0.04, 0.44], [-0.2, 0, 0.04, 0.44]].forEach(([x, z, w, d]) => put(g, box(w, 0.32, d, 0.01), '#d9a970', x, 0, z)); put(g, box(0.4, 0.04, 0.4, 0.01), '#a06f3c', 0, -0.15, 0); return g; },
    snail() { const g = new THREE.Group(); put(g, new THREE.CapsuleGeometry(0.11, 0.5, 4, 12), '#e8c39a', 0.05, -0.1, 0).rotation.z = Math.PI / 2; put(g, ball(0.26), '#b06bd6', -0.08, 0.16, 0).scale.z = 0.7; const s = put(g, new THREE.TorusGeometry(0.13, 0.04, 8, 18), '#8a48b0', -0.08, 0.16, 0.13); s.castShadow = false; [-0.05, 0.05].forEach((z) => { put(g, cyl(0.015, 0.015, 0.2, 6), '#e8c39a', 0.36, 0.08, z).rotation.z = -0.25; put(g, ball(0.045, 8), '#ffffff', 0.39, 0.2, z); put(g, ball(0.022, 6), lit('#10142a'), 0.42, 0.2, z); }); return g; },
  };
  const deskDuck = make.duck(); deskDuck.scale.setScalar(0.62); deskDuck.position.set(0.58, 0.97, 0.12); deskDuck.rotation.y = -0.9; desk.add(deskDuck);
  // The office cat
  const cat = new THREE.Group(); scene.add(cat); const catBody = new THREE.Group(); cat.add(catBody);
  put(catBody, new THREE.CapsuleGeometry(0.16, 0.32, 4, 14), '#3b3f5c', 0, 0.28, 0).rotation.z = Math.PI / 2; const catHead = new THREE.Group(); catHead.position.set(0.32, 0.44, 0); catBody.add(catHead);
  put(catHead, ball(0.18), '#3b3f5c'); [-0.09, 0.09].forEach((z) => { put(catHead, new THREE.ConeGeometry(0.06, 0.14, 4), '#3b3f5c', 0, 0.19, z); put(catHead, ball(0.035, 8), lit('#c9ff6a'), 0.155, 0.03, z * 0.8); }); put(catHead, ball(0.02, 6), '#ff9ab0', 0.18, -0.03, 0);
  const paws = [[0.18, 0.09], [0.18, -0.09], [-0.18, 0.09], [-0.18, -0.09]].map(([x, z]) => put(catBody, cyl(0.045, 0.05, 0.2, 8), '#eef1f8', x, 0.1, z)); const tail = put(catBody, new THREE.CapsuleGeometry(0.035, 0.36, 4, 8), '#3b3f5c', -0.36, 0.5, 0); tail.rotation.z = 0.5;
  const catState = { x: -0.6, z: 2.0, goal: 1.3, wait: 3, scare: 0 }; cat.position.set(catState.x, 0, catState.z);

  // ── Particles: one pool of confetti, one of smoke ──
  const N = SLOW ? 70 : 160, bits = Array.from({ length: N }, () => ({ life: 0 })), bitGeo = new THREE.BoxGeometry(0.1, 0.1, 0.02);
  const bitMesh = new THREE.InstancedMesh(bitGeo, new THREE.MeshBasicMaterial(), N); bitMesh.frustumCulled = false; scene.add(bitMesh);
  const puffs = Array.from({ length: SLOW ? 14 : 26 }, () => { const m = new THREE.Mesh(ball(0.3, 10), new THREE.MeshToonMaterial({ color: '#8a90ab', gradientMap: ramp, transparent: true })); m.visible = false; scene.add(m); return { m, life: 0, max: 1, v: new THREE.Vector3() }; });
  const dummy = new THREE.Object3D(), tint = new THREE.Color(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < N; i += 1) { bitMesh.setMatrixAt(i, HIDE); bitMesh.setColorAt(i, tint.set('#ffffff')); }
  const burst = (x, y, z, n, power, colors = ['#3ddc97', '#f2c14e', '#35c4e6', '#a78bfa', '#ff5c77', '#ffffff']) => {
    if (CALM) return; let left = n;
    bits.forEach((b, i) => { if (b.life > 0 || left <= 0) return; left -= 1; Object.assign(b, { life: rnd(0.9, 2.2), x, y, z, vx: rnd(-1, 1) * power, vy: rnd(0.4, 1.3) * power, vz: rnd(-0.4, 0.9) * power, s: rnd(0.6, 1.5), a: rnd(0, 6), w: rnd(-12, 12) }); bitMesh.setColorAt(i, tint.set(pickOne(colors))); }); bitMesh.instanceColor.needsUpdate = true;
  };
  const smoke = (x, y, z, n, dark, power = 1) => { let left = n; puffs.forEach((p) => { if (p.life > 0 || left <= 0) return; left -= 1; p.max = p.life = rnd(0.7, 1.5); p.m.position.set(x + rnd(-0.4, 0.4), y + rnd(-0.2, 0.3), z + rnd(-0.2, 0.4)); p.v.set(rnd(-1.4, 1.4) * power, rnd(0.6, 2) * power, rnd(-0.2, 1) * power); p.m.material.color.set(dark ? pickOne(['#3a3f58', '#5b617e', '#23273c']) : pickOne(['#c9d1e2', '#a3acc2'])); p.m.visible = true; }); };

  // ── Speech bubbles ──
  const bubbles = {};
  const say = (who, text, secs = 2.8) => {
    let b = bubbles[who];
    if (!b) { const e = document.createElement('div'); e.className = `ms-say ${who}`; overlay.appendChild(e); b = bubbles[who] = { e, until: 0 }; }
    b.e.textContent = text; b.until = t + secs; b.e.classList.remove('on'); b.e.getBoundingClientRect(); b.e.classList.add('on');
  };
  const hush = () => Object.values(bubbles).forEach((b) => { b.until = 0; }); // old jokes leave before the next one
  const anchor = new THREE.Vector3();
  const anchorOf = { laura: () => anchor.set(laura.x, 2.62, laura.z), you: () => anchor.set(you.x, 2.62, you.z), machine: () => anchor.set(0, 3.3, 0), cat: () => anchor.set(cat.position.x, 0.95, cat.position.z), duck: () => anchor.set(-2.1, 1.5, 1.3) };

  // ── Timing helpers ──
  let t = 0, trauma = 0, squash = 0, working = false, broken = 0, lastTouch = 0, asleep = false, talking = false, typing = 0, party = 0, hiccup = 0, streak = 0, focus = 0, full = false;
  let tweens = [];
  const tween = (dur, step, done, wait = 0) => tweens.push({ at: -wait, dur, step, done });
  const after = (wait, fn) => tween(0.001, () => {}, fn, wait);
  const shake = (v) => { if (!CALM) trauma = Math.min(1, trauma + v); };
  const wake = () => { lastTouch = t; if (asleep) { asleep = false; laura.jump = 1; if (bubbles.laura) bubbles.laura.until = 0; } };

  // ── Things in flight ──
  let junk = [], gifts = [];
  const flying = [];
  const launch = (m, from, to, time, hit) => {
    const G = 9.5; m.position.copy(from); scene.add(m);
    flying.push({ m, age: 0, time, hit, v: new THREE.Vector3((to.x - from.x) / time, (to.y - from.y) / time + G * time / 2, (to.z - from.z) / time), w: new THREE.Vector3(rnd(-7, 7), rnd(-3, 3), rnd(-9, 9)), g: G, bounces: 0 });
  };
  const drop = (m) => { scene.remove(m); }; // shapes are freed together when the stage closes
  const keepTidy = () => { while (junk.length > 12) { const m = junk.shift(); tween(0.3, (k) => m.scale.setScalar(Math.max(0.001, 1 - k)), () => drop(m)); } };
  const mouth = () => new THREE.Vector3(1.75, 1.35, -0.55);

  const short = (v) => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); return s.length > 26 ? `${s.slice(0, 24)}…` : s; };
  const line = (key, want) => { const list = SAY[key], ok = want && want.length <= 12; return pickOne(ok ? list : list.filter((s) => !s.includes('{want}'))).replace('{want}', want); };
  let lastJunk = '';

  function deliver(o) {
    const want = short(o.want), got = short(o.got), n = o.index + 1;
    hush(); squash = 1; streak = o.kind === 'pass' ? streak + 1 : 0;
    hud.textContent = `Order ${n} of ${total}${streak >= 2 ? `  ·  ${streak} in a row` : ''}`; hud.classList.toggle('hot', streak >= 3);
    caption.className = `ms-cap on ${o.kind === 'pass' ? 'ok' : 'bad'}`;
    if (o.kind === 'pass') {
      caption.textContent = `Order ${n}: right answer`; setMood('happy', 0.9); sfx.play('ding', streak - 1);
      const g = make.gift(streak >= 3), k = gifts.length, slot = new THREE.Vector3(cart.position.x + ((k % 3) - 1) * 0.42, 0.57 + Math.floor(k / 6) * 0.36, cart.position.z + (Math.floor(k / 3) % 2 ? -0.21 : 0.21)); gifts.push(g);
      const from = mouth(); scene.add(g);
      tween(CALM ? 0.25 : 0.5, (q) => { g.position.lerpVectors(from, slot, q); g.position.y += Math.sin(q * Math.PI) * 1.3; g.rotation.set(q * Math.PI * 2, 0, 0); }, () => { g.rotation.set(0, 0, 0); cart.userData.squash = 1; sfx.play('pop'); burst(slot.x, slot.y, slot.z, 10, 2.4); tween(0.25, (q) => g.scale.set(1 + (1 - q) * 0.35, 1 - (1 - q) * 0.4, 1 + (1 - q) * 0.35)); });
      if (streak === 3 || streak === 6) { say('laura', pickOne(SAY.streak)); laura.cheer = 1; you.cheer = 1; }
      return;
    }
    if (o.kind === 'crash') {
      caption.textContent = `Order ${n}: your code crashed`;
      if (broken) { sfx.play('fizz'); smoke(0, 2.6, -0.2, 6, true, 0.7); shake(0.2); if (broken === 1) say('laura', pickOne(SAY.again)); broken += 1; setMood('dead'); return; }
      broken = 1; setMood('dead'); sfx.play('boom'); shake(1); smoke(0.2, 2, 0.4, 26, true, 1.7); burst(0, 2.4, 0.4, 60, 6, ['#6dff5a', '#a8ff7a', '#3fd64a', '#f2c14e']);
      if (!CALM) { glow.color.set('#ff7a2f'); glow.intensity = 90; }
      [you, laura].forEach((p) => { p.slime = 1; p.hit = 1; }); catState.scare = 1; after(0.9, () => say('laura', pickOne(SAY.crash), 3.2)); after(0.5, () => say('cat', '!!!', 1)); return;
    }
    if (o.kind === 'slow') {
      caption.textContent = `Order ${n}: too slow, time ran out`; setMood('sick', 1.4); sfx.play('slide'); const s = make.snail(); s.position.set(1.8, 0.24, 0.5); scene.add(s); junk.push(s);
      tween(2.6, (q) => { s.position.x = 1.8 + q * 0.9; s.scale.x = 1 + Math.sin(q * 26) * 0.09; s.position.z = 0.5 + q * 1.1; s.rotation.y = -0.8; }); say('laura', pickOne(SAY.slow)); keepTidy(); return;
    }
    if (o.kind === 'offline') { caption.textContent = 'The code runner did not answer. This does not count.'; setMood('off'); plug.visible = true; sfx.play('slide'); if (!offlineSaid) say('laura', pickOne(SAY.offline), 3.4); offlineSaid = true; return; }
    const empty = o.kind === 'empty', thing = empty ? 'empty' : pickOne(JUNK.filter((j) => j !== lastJunk)); if (!empty) lastJunk = thing;
    caption.textContent = empty ? `Order ${n}: wanted ${want}, but nothing came back` : `Order ${n}: wanted ${want}, got ${got}`;
    setMood('sick', 1.1); sfx.play(thing === 'duck' ? 'quack' : 'boing'); const m = make[thing](), target = Math.random() < 0.75 ? laura : you;
    const words = o.kind === 'close' ? pickOne(SAY.close) : line(empty ? 'empty' : thing, want);
    launch(m, mouth(), new THREE.Vector3(target.x + 0.1, 1.95, target.z + 0.25), target === laura ? 0.62 : 0.9, () => { target.hit = 1; shake(0.35); sfx.play('bonk'); burst(target.x, 2.1, target.z + 0.4, 8, 2, ['#ffe04a', '#ffffff']); say('laura', words); });
    junk.push(m); keepTidy();
  }

  // ── Orders: a crate rides in, the machine chews until the real result is there, then delivers ──
  let total = 0, results = [], order = null, finale = null, finished = null, next = 0, offlineSaid = false;
  function newOrder() {
    const m = make.crate(); scene.add(m); order = { m, state: 'ride', at: 0 }; m.position.set(-5.4, 1.2, -0.7);
    hud.textContent = `Order ${next + 1} of ${total}`; hud.classList.remove('hot');
  }
  function runOrders(dt) {
    if (!order) return;
    const pace = 1 + Math.min(3, results.length) * 0.55; order.at += dt * pace;
    if (order.state === 'ride') {
      const k = clamp(order.at / 0.55, 0, 1); order.m.position.x = -5.4 + k * 4.1; order.m.position.y = 1.2 + Math.abs(Math.sin(k * 9)) * 0.06;
      if (k >= 1) { drop(order.m); order.state = 'chew'; order.at = 0; if (!broken) setMood('chew'); squash = 0.6; sfx.play('pop'); }
    } else if (order.state === 'chew') {
      working = true;
      if (results.length && order.at > 0.5) { working = false; const r = results.shift(); order.state = 'rest'; order.at = 0; order.hold = r.kind === 'pass' ? 0.55 : r.kind === 'crash' && !broken ? 1.6 : 1.15; next += 1; deliver(r); }
    } else if (order.at > order.hold) {
      order = null;
      if (next < total) newOrder(); else if (finale) finish(); // waits here until the last result was told
    }
  }
  function finish() {
    caption.className = 'ms-cap'; const { passed } = finale, all = passed === total && total > 0, share = total ? passed / total : 0; finale = null;
    if (all) {
      party = 3; sfx.play('win'); setMood('love', 3); sign.redraw(signFace(1, '#3ddc97')); say('laura', pickOne(SAY.win), 3.4); say('you', 'YES!', 2); hud.textContent = `All ${total} orders right`; hud.classList.add('hot'); caption.className = 'ms-cap';
      [0, 0.35, 0.8, 1.3].forEach((w, i) => after(w, () => burst([0, -3, 3, 0][i], 2.6, 0.6, 40, 5.5)));
    } else if (!offlineSaid) { sfx.play('sad'); laura.palm = 1; setMood('sick', 2.5); hud.textContent = `${passed} of ${total} orders right`; say('laura', pickOne(share >= 0.7 ? SAY.nearly : share > 0 ? SAY.some : SAY.none), 3.6); }
    after(all ? 3 : 2.6, () => { const f = finished; finished = null; if (f) f(); });
  }

  // ── Every frame ──
  function movePerson(p, dt, extra) {
    const { a } = p; kit.idle(a, t + p.x, null); a.root.position.set(p.x, 0, p.z); a.root.rotation.set(0, p.ry, 0); a.root.scale.set(1, 1, 1); a.head.rotation.x = 0; a.armL.rotation.z = -0.16; a.armR.rotation.z = 0.16;
    if (extra) extra(a);
    if (party > 0) { const b = Math.abs(Math.sin(t * 7 + p.x)); a.root.position.y = CALM ? 0 : b * 0.28; a.root.rotation.y = p.ry + (CALM ? 0 : Math.sin(t * 3.5) * 0.7); a.armL.rotation.x = a.armR.rotation.x = -2.7 + Math.sin(t * 14) * 0.3; }
    else if (p.cheer > 0) { p.cheer = Math.max(0, p.cheer - dt); a.root.position.y = Math.abs(Math.sin(p.cheer * 9)) * 0.22; a.armL.rotation.x = a.armR.rotation.x = -2.6; }
    if (p.jump > 0) { p.jump = Math.max(0, p.jump - dt * 2.4); a.root.position.y += Math.sin(p.jump * Math.PI) * 0.35; }
    if (p.hit > 0) { p.hit = Math.max(0, p.hit - dt * 1.5); const k = p.hit; a.head.rotation.z = Math.sin(t * 30) * 0.4 * k; a.head.rotation.x = -0.4 * k; const s = Math.max(0, k - 0.6); a.root.scale.set(1 + s * 0.5, 1 - s * 0.6, 1 + s * 0.5); a.armL.rotation.z = -0.16 - k * 1.2; a.armR.rotation.z = 0.16 + k * 1.2; a.eyes.forEach((e) => { e.scale.y = k > 0.4 ? 0.15 : 1; }); }
    if (p.slime > 0 || p.slimey) { p.slime = Math.max(0, p.slime - dt / 4.5); const k = Math.min(1, p.slime * 1.6) * 0.86; p.slimey = p.slime > 0; p.skins.forEach((s) => s.m.color.copy(s.c).lerp(tint.set('#6dff5a'), k)); if (k > 0.05) a.eyes.forEach((e) => { e.children[0].material.color.set('#121521'); }); }
  }
  function frame(dt) {
    t += dt; tweens = tweens.filter((w) => { w.at += dt; if (w.at < 0) return true; const k = Math.min(1, w.at / w.dur); w.step(k); if (k < 1) return true; if (w.done) w.done(); return false; });
    runOrders(dt); if (party > 0) party -= dt;
    // machine
    squash = Math.max(0, squash - dt * 3.2); hiccup = Math.max(0, hiccup - dt * 2);
    const chug = working && !CALM ? Math.sin(t * 26) : 0, breath = Math.sin(t * 2) * 0.012, kick = CALM ? 0 : Math.sin(squash * Math.PI * 2) * squash * 0.22 + Math.sin(hiccup * 18) * hiccup * 0.1;
    body.scale.set(1 - chug * 0.025 + kick, 1 + chug * 0.045 + breath - kick * 1.2, 1 - chug * 0.025 + kick); body.rotation.z = chug * 0.02 + (broken ? 0.07 : 0) + (party > 0 && !CALM ? Math.sin(t * 7) * 0.12 : 0);
    if (working && Math.floor(t * 7) !== Math.floor((t - dt) * 7)) sfx.play('chug');
    if (working && !CALM && Math.random() < dt * 3) smoke(-0.35, 3, -0.7, 1, false, 0.5);
    if (broken && !CALM && Math.random() < dt * 1.6) smoke(rnd(-0.6, 0.8), 2.7, -0.5, 1, true, 0.4);
    cog.rotation.z += dt * (working ? 9 : 0.6); const roll = order && order.state === 'ride' ? 7 : 0; if (roll) slats.forEach((s) => { s.position.x += dt * roll; if (s.position.x > -1.45) s.position.x -= 3.6; });
    if (moodUntil && t > moodUntil) setMood(broken ? 'dead' : 'idle'); else if (!moodUntil && (mood === 'idle' || mood === 'blink')) setMood(t % 4.2 < 0.14 ? 'blink' : 'idle');
    glow.intensity += (14 - glow.intensity) * Math.min(1, dt * 3); if (glow.intensity < 20) glow.color.set(accent); if (party > 0 && !CALM) glow.color.setHSL((t * 0.7) % 1, 0.9, 0.6);
    cart.userData.squash = Math.max(0, (cart.userData.squash || 0) - dt * 5); cart.scale.y = 1 - cart.userData.squash * 0.2;
    // people
    typing = Math.max(0, typing - dt);
    movePerson(you, dt, (a) => { a.armL.rotation.x = -0.95 + (typing > 0 ? Math.sin(t * 24) * 0.16 : 0); a.armR.rotation.x = -0.95 + (typing > 0 ? Math.cos(t * 27) * 0.16 : 0); a.head.rotation.x = working ? 0 : 0.16; if (working) a.head.rotation.y = 0.55; });
    if (!asleep && !working && !order && party <= 0 && t - lastTouch > 45) { asleep = true; say('laura', 'Zzz', 3600); }
    if (t % 11 < dt) laura.sip = 1; laura.sip = Math.max(0, laura.sip - dt * 0.55);
    movePerson(laura, dt, (a) => {
      a.armR.rotation.x = -0.75; const sip = Math.sin(laura.sip * Math.PI); if (laura.sip > 0) a.armR.rotation.x = -0.75 - sip * 1.25;
      if (asleep) { a.head.rotation.set(0.42 + Math.sin(t * 1.4) * 0.05, 0, 0.18); a.eyes.forEach((e) => { e.scale.y = 0.1; }); a.armR.rotation.x = -0.4; }
      else if (talking) { a.head.rotation.x = Math.sin(t * 9) * 0.07; a.armL.rotation.x = -0.8 + Math.sin(t * 4) * 0.35; }
      else if (working) a.head.rotation.y = -0.6;
      if (laura.palm > 0) { laura.palm = Math.max(0, laura.palm - dt / 2.4); a.armL.rotation.x = -2.35; a.armL.rotation.z = 0.35; a.head.rotation.set(0.3, Math.sin(t * 5) * 0.15, 0); }
    });
    // cat
    const cs = catState; if (cs.scare > 0) { cs.scare = Math.max(0, cs.scare - dt); cs.wait = 0; cat.position.y = Math.max(0, Math.sin(Math.min(1, (1 - cs.scare) * 2) * Math.PI)) * 1.3; if (cs.scare < 0.5) cs.goal = 5.2; }
    const dx = cs.goal - cs.x, walk = cs.wait <= 0 && Math.abs(dx) > 0.05; cs.wait -= dt;
    if (walk) { cs.x += Math.sign(dx) * dt * (Math.abs(cs.goal) > 4 ? 3.4 : 0.8); cat.rotation.y = dx > 0 ? 0 : Math.PI; } else if (cs.wait <= -0.1 && Math.abs(dx) <= 0.05) { cs.wait = rnd(4, 9); cs.goal = rnd(-1.7, 1.9); }
    cat.position.x = cs.x; paws.forEach((p, i) => { p.rotation.z = walk ? Math.sin(t * 13 + (i % 3 ? 0 : Math.PI)) * 0.5 : 0; }); tail.rotation.z = 0.5 + Math.sin(t * 2.4) * 0.3; catBody.position.y = party > 0 && !CALM ? Math.abs(Math.sin(t * 9)) * 0.3 : 0; catHead.rotation.y = walk ? 0 : Math.sin(t * 0.8) * 0.5 - 0.6;
    // flying things
    for (let i = flying.length - 1; i >= 0; i -= 1) {
      const f = flying[i]; f.age += dt; f.v.y -= f.g * dt; f.m.position.addScaledVector(f.v, dt); f.m.rotation.x += f.w.x * dt; f.m.rotation.z += f.w.z * dt;
      if (f.hit && f.age >= f.time) { f.hit(); f.hit = null; f.v.set(rnd(-2.6, -0.4), 3.2, rnd(0.9, 2)); }
      if (f.m.position.y < 0.27) { f.m.position.y = 0.27; f.v.y *= -0.42; f.v.x *= 0.6; f.v.z *= 0.6; f.w.multiplyScalar(0.5); f.bounces += 1; if (f.bounces > 3) { f.m.rotation.x *= 0.1; f.m.rotation.z = Math.sin(f.m.rotation.z) * 0.3; flying.splice(i, 1); } }
      f.m.position.z = Math.min(f.m.position.z, 2.3); if (Math.abs(f.m.position.x) > 5) f.v.x *= -1;
    }
    // particles
    let live = false; bits.forEach((b, i) => { if (b.life <= 0) return; live = true; b.life -= dt; b.vy -= 7 * dt; b.vx *= 1 - dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.w * dt; if (b.life <= 0 || b.y < 0) { b.life = 0; bitMesh.setMatrixAt(i, HIDE); return; } dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(b.a, b.a * 0.7, b.a * 0.4); dummy.scale.setScalar(b.s * Math.min(1, b.life * 3)); dummy.updateMatrix(); bitMesh.setMatrixAt(i, dummy.matrix); }); if (live) bitMesh.instanceMatrix.needsUpdate = true;
    puffs.forEach((p) => { if (p.life <= 0) return; p.life -= dt; const k = 1 - p.life / p.max; p.m.position.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - dt * 1.6); p.m.scale.setScalar(0.4 + k * 2); p.m.material.opacity = (1 - k) * 0.9; if (p.life <= 0) p.m.visible = false; });
    // camera
    trauma = Math.max(0, trauma - dt * 1.5); const s = trauma * trauma; focus += ((order || party > 0 ? 1 : 0) - focus) * Math.min(1, dt * 2.5);
    const portrait = cam.aspect < 0.9, w = portrait ? 9.4 : 10.6, tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), dist = Math.max(4.7 / (2 * tan), w / (2 * tan * cam.aspect)) * (1 - focus * (full ? 0.05 : 0.09));
    const sway = CALM ? 0 : Math.sin(t * 0.35) * 0.35; cam.position.set(sway + (portrait ? 0.4 : 0.2) + rnd(-1, 1) * s * 0.5, 1.95 + dist * 0.17 + rnd(-1, 1) * s * 0.4, dist * 0.985); cam.lookAt(portrait ? 0.4 : 0.2, 1.62, 0); cam.rotation.z += rnd(-1, 1) * s * 0.05;
  }
  let W = 0, H = 0;
  function placeBubbles() {
    Object.entries(bubbles).forEach(([who, b]) => {
      if (t > b.until) { b.e.classList.remove('on'); return; }
      anchorOf[who]().project(cam); const bw = b.e.offsetWidth, bh = b.e.offsetHeight, x = clamp((anchor.x + 1) / 2 * W - bw / 2, 6, Math.max(6, W - bw - 6)), y = clamp((1 - anchor.y) / 2 * H - bh - 8, full ? 78 : 6, H - bh - 6);
      b.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    });
  }
  const size = () => { W = host.clientWidth; H = host.clientHeight; if (!W || !H) return; renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); overlay.classList.toggle('big', H > 420); };
  const ro = new ResizeObserver(size); ro.observe(host); size(); setMood('idle');
  let raf = 0, last = performance.now();
  const loop = (now) => {
    raf = requestAnimationFrame(loop); const calm = !order && !flying.length && party <= 0 && !tweens.length;
    if (document.hidden || !W || !H) { last = now; return; } if (calm && now - last < 32) return; // 30 frames while nothing happens, so typing stays smooth
    let dt = Math.min(0.1, (now - last) / 1000); last = now; while (dt > 0) { frame(Math.min(dt, 0.034)); dt -= 0.034; } renderer.render(scene, cam); placeBubbles();
  };
  raf = requestAnimationFrame(loop);

  // ── Poking things ──
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const targets = [[cat, 'cat'], [deskDuck, 'duck'], [laura.a.root, 'laura'], [you.a.root, 'you'], [machine, 'machine']];
  const under = (e) => { const r = renderer.domElement.getBoundingClientRect(); ptr.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ptr, cam); let best = null; targets.forEach(([o, id]) => { const h = ray.intersectObject(o, true)[0]; if (h && (!best || h.distance < best.d)) best = { d: h.distance, id }; }); return best?.id; };
  const onDown = (e) => {
    const id = under(e); if (!id || order || party > 0) return; wake();
    if (id === 'cat') { sfx.play('meow'); say('cat', pickOne(SAY.pokeCat)); catState.wait = 3; }
    if (id === 'duck') { sfx.play('quack'); say('duck', pickOne(SAY.pokeDuck), 4); tween(0.4, (k) => deskDuck.scale.set(0.62 * (1 + Math.sin(k * 9) * 0.3 * (1 - k)), 0.62 * (1 - Math.sin(k * 9) * 0.4 * (1 - k)), 0.62)); }
    if (id === 'laura') { sfx.play('pop'); laura.jump = 1; say('laura', pickOne(SAY.poke)); }
    if (id === 'you') { sfx.play('pop'); you.jump = 1; say('you', pickOne(SAY.pokeYou)); }
    if (id === 'machine') { sfx.play('honk'); hiccup = 1; if (!broken) setMood('smug', 1.4); say('machine', pickOne(SAY.pokeBox)); }
  };
  const onMove = (e) => { renderer.domElement.style.cursor = !order && under(e) ? 'pointer' : 'default'; };
  renderer.domElement.addEventListener('pointerdown', onDown); renderer.domElement.addEventListener('pointermove', onMove);
  after(0.8, () => { say('machine', 'Code goes in. Magic comes out. Usually.', 3.6); tween(0.5, (k) => machine.scale.setScalar(outBack(inOut(k)) || 0.001)); });

  const clearShow = () => { results = []; if (order) drop(order.m); order = null; working = false; finale = null; };
  return {
    start(count) {
      clearShow(); wake(); hush(); total = count; next = 0; streak = 0; broken = 0; offlineSaid = false; plug.visible = false; setMood('idle'); sign.redraw(signFace(0, '#ff6b6b'));
      gifts.forEach(drop); gifts = []; caption.className = 'ms-cap'; say('laura', pickOne(SAY.start), 2.4); if (total) newOrder();
    },
    test(r) { results.push(r); },
    // Resolves when the last delivery and the ending have played
    end(sum) { return new Promise((done) => { if (!total) { done(); return; } finished = done; finale = sum; if (!order && next >= total) finish(); }); },
    skip() { clearShow(); party = 0; tweens = tweens.filter((w) => !w.done); caption.className = 'ms-cap'; hud.textContent = ''; const f = finished; finished = null; if (f) f(); },
    busy() { wake(); working = true; if (!broken) setMood('chew'); },
    ran(ok) { working = false; squash = 1; if (ok) { broken = 0; setMood('happy', 1.6); sfx.play('ding', 2); say('machine', 'It runs! Now test it.', 2.6); } else { hud.textContent = ''; total = 1; deliver({ kind: 'crash', index: 0 }); hud.textContent = ''; caption.textContent = 'Your code crashed. The error is in the output.'; } },
    idle() { working = false; setMood(broken ? 'dead' : 'idle'); },
    type() { typing = 0.5; wake(); },
    talk(v) { talking = v; if (v) wake(); },
    big(v) { full = v; },
    sound(v) { sfx.set(v); if (v) sfx.play('pop'); },
    destroy() {
      cancelAnimationFrame(raf); ro.disconnect(); sfx.close(); const f = finished; finished = null; if (f) f();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
      [night, sign, faceTex].forEach((x) => x.t.dispose()); ramp.dispose(); bitMesh.dispose(); kit.destroy(); renderer.dispose(); renderer.domElement.remove(); overlay.remove();
    },
  };
}
