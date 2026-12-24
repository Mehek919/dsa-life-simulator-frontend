import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

// Game feel, in one place. The controls stay the same on every page; this file changes the mood.
//   Zones:   each area gets its own accent colour (src/index.css) and moving background (below).
//   Moments: celebrate(), pulseZone(), enterZone(), <CountUp>, <StreakFlame> and the rank-up screen.
// Everything rests for people who ask for reduced motion, and runs lighter on slower devices.

const ZONES = [
  [/^\/(arena|contest)/i, 'battle'],
  [/^\/mock-interview/i, 'interview'],
  [/^\/incident/i, 'incident'],
  [/^\/(roadmap|lab|visualizer|hub|code-review|team-sim|skills|home)(\/|$)/i, 'learn'],
  [/^\/game/i, 'odyssey'],
  [/^\/(leaderboard|profile|submissions|office|story)/i, 'records'],
];
export const zoneOf = (path) => (ZONES.find(([re]) => re.test(path)) || [null, 'focus'])[1];

export const calmMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const slowDevice = () => (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
const send = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));

export const celebrate = () => send('gf:celebrate');
export const pulseZone = () => send('gf:pulse');
// Plays the doorway transition, then runs go() while the screen is covered.
export const enterZone = ({ label, color, go }) => { if (calmMotion()) go(); else send('gf:enter', { label, color, go }); };
// The Odyssey borrows the colour of the district the player is in. Mixed with white so dark brand colours stay readable.
export const setZoneAccent = (color) => {
  const s = document.documentElement.style;
  if (color) s.setProperty('--app-accent', `color-mix(in srgb, ${color} 72%, white)`); else s.removeProperty('--app-accent');
};

// ─── Moving backgrounds ───────────────────────────────────────────────────────
const rnd = (a, b) => a + Math.random() * (b - a);
const makers = {
  battle: (w, h) => ({ x: rnd(0, w), y: rnd(0, h), v: rnd(26, 80), r: rnd(0.8, 2.4), p: rnd(0, 7) }),
  interview: (w, h) => ({ x: rnd(0, w), y: rnd(0, h), v: rnd(3, 9), r: rnd(0.6, 1.6), p: rnd(0, 7) }),
  learn: (w, h) => ({ x: rnd(0, w), y: rnd(0, h), vx: rnd(-9, 9), vy: rnd(-9, 9), r: rnd(1.4, 2.6) }),
  odyssey: (w, h) => ({ x: rnd(0, w), y: rnd(0, h), v: rnd(5, 14), r: rnd(1, 2.6), p: rnd(0, 7) }),
  records: (w, h) => ({ x: rnd(0, w), y: rnd(0, h), v: rnd(8, 22), r: rnd(1, 2.6), p: rnd(0, 7) }),
};
const COUNT = { battle: 60, interview: 34, learn: 38, odyssey: 44, records: 48 };

function paint(g, zone, bits, w, h, t, dt, pulse) {
  g.clearRect(0, 0, w, h);
  bits.forEach((b) => {
    if (zone === 'learn') { b.x = (b.x + b.vx * dt + w) % w; b.y = (b.y + b.vy * dt + h) % h; g.globalAlpha = 0.5; }
    else if (zone === 'records') { b.y += b.v * dt; b.x += Math.sin(t + b.p) * 8 * dt; if (b.y > h) { b.y = -4; b.x = rnd(0, w); } g.globalAlpha = 0.18 + 0.4 * Math.abs(Math.sin(t * 1.4 + b.p)); }
    else {
      b.y -= b.v * dt * (1 + pulse * 5); b.x += Math.sin(t * 0.9 + b.p) * 12 * dt; if (b.y < -4) { b.y = h + 4; b.x = rnd(0, w); }
      g.globalAlpha = zone === 'battle' ? 0.2 + 0.55 * (b.y / h) : 0.15 + 0.35 * Math.abs(Math.sin(t * 0.8 + b.p));
    }
    if (zone === 'battle') g.fillRect(b.x, b.y, b.r, b.r * 3.2);
    else if (zone === 'records') { g.save(); g.translate(b.x, b.y); g.rotate(0.785); g.fillRect(-b.r, -b.r, b.r * 2, b.r * 2); g.restore(); }
    else { g.beginPath(); g.arc(b.x, b.y, b.r, 0, 6.283); g.fill(); }
  });
  if (zone === 'learn') { // nearby dots link up, like a graph being explored
    g.lineWidth = 1;
    for (let i = 0; i < bits.length; i += 1) for (let j = i + 1; j < bits.length; j += 1) {
      const d = Math.hypot(bits[i].x - bits[j].x, bits[i].y - bits[j].y);
      if (d < 150) { g.globalAlpha = 0.22 * (1 - d / 150); g.beginPath(); g.moveTo(bits[i].x, bits[i].y); g.lineTo(bits[j].x, bits[j].y); g.stroke(); }
    }
  }
  g.globalAlpha = 1;
}

function Atmosphere({ zone }) {
  const ref = useRef(null);
  const [flash, setFlash] = useState(0);
  useEffect(() => {
    const cv = ref.current; if (!cv || !makers[zone]) return undefined;
    const g = cv.getContext('2d'), still = calmMotion(), slow = slowDevice(), gap = 1000 / (slow ? 20 : 30);
    let w = 0, h = 0, bits = [], raf = 0, last = 0, tinted = -1e9, pulse = 0;
    const tint = () => { const c = getComputedStyle(cv).color; g.fillStyle = c; g.strokeStyle = c; };
    const size = () => {
      const k = Math.min(window.devicePixelRatio || 1, 1.5); w = window.innerWidth; h = window.innerHeight;
      cv.width = w * k; cv.height = h * k; g.setTransform(k, 0, 0, k, 0, 0);
      const n = Math.round(COUNT[zone] * (slow ? 0.5 : 1) * Math.min(1, w / 900 + 0.25));
      bits = Array.from({ length: n }, () => makers[zone](w, h)); tint(); if (still) paint(g, zone, bits, w, h, 1, 0, 0);
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (now - last < gap) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (now - tinted > 700) { tinted = now; tint(); }
      pulse = Math.max(0, pulse - dt * 0.8);
      paint(g, zone, bits, w, h, now / 1000, dt, pulse);
    };
    const onPulse = () => { pulse = 1; if (!still) setFlash((f) => f + 1); };
    const onHide = () => { cancelAnimationFrame(raf); if (!document.hidden && !still) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    size(); onHide();
    window.addEventListener('resize', size); window.addEventListener('gf:pulse', onPulse); document.addEventListener('visibilitychange', onHide);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', size); window.removeEventListener('gf:pulse', onPulse); document.removeEventListener('visibilitychange', onHide); };
  }, [zone]);
  return (
    <div className={`gf-air gf-${zone}`} aria-hidden="true">
      <i className="gf-light" />
      {makers[zone] && <canvas ref={ref} />}
      {flash > 0 && <i key={flash} className="gf-shock" />}
    </div>
  );
}

// ─── Moment: tests passed ─────────────────────────────────────────────────────
function Burst() {
  const ref = useRef(null);
  useEffect(() => {
    let raf = 0;
    const go = () => {
      const cv = ref.current; if (!cv || calmMotion()) return;
      cancelAnimationFrame(raf);
      const g = cv.getContext('2d'), w = cv.width = window.innerWidth, h = cv.height = window.innerHeight;
      const colors = ['#3ddc97', '#f2c14e', '#35c4e6', '#a78bfa', '#ff5c77'], glyphs = ['{ }', '</>', '[ ]', '++', '=>'];
      const bits = Array.from({ length: slowDevice() ? 50 : 110 }, (_, i) => {
        const a = rnd(0, 6.283), v = rnd(200, 860);
        return { x: w / 2, y: h * 0.42, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 260, s: rnd(5, 11), a: rnd(0, 6), va: rnd(-9, 9), c: colors[i % 5], t: i % 4 === 0 ? glyphs[i % glyphs.length] : null };
      });
      const start = performance.now(); let last = start;
      const frame = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000), age = (now - start) / 1000; last = now; g.clearRect(0, 0, w, h);
        if (age > 2.4) return;
        g.globalAlpha = Math.min(1, (2.4 - age) * 1.4); g.font = '700 18px "JetBrains Mono", monospace';
        bits.forEach((b) => {
          b.vx *= 1 - 1.5 * dt; b.vy = b.vy * (1 - 1.1 * dt) + 720 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
          g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.fillStyle = b.c; if (b.t) g.fillText(b.t, -14, 6); else g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); g.restore();
        });
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    };
    window.addEventListener('gf:celebrate', go);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('gf:celebrate', go); };
  }, []);
  return <canvas ref={ref} className="gf-burst" aria-hidden="true" />;
}

// ─── Moment: walking through a door ───────────────────────────────────────────
function Doorway() {
  const [door, setDoor] = useState(null);
  useEffect(() => {
    let a = 0, b = 0;
    const on = ({ detail }) => {
      clearTimeout(a); clearTimeout(b); setDoor(detail);
      a = setTimeout(detail.go, 480); b = setTimeout(() => setDoor(null), 1350);
    };
    window.addEventListener('gf:enter', on);
    return () => { clearTimeout(a); clearTimeout(b); window.removeEventListener('gf:enter', on); };
  }, []);
  return door && <div className="gf-door" style={{ '--d': door.color }} role="status"><b>{door.label}</b></div>;
}

// ─── Moment: rank up ──────────────────────────────────────────────────────────
const RANKS = { 1: 'Junior', 2: 'Mid', 3: 'Senior', 4: 'Lead', 5: 'Legend' };
function RankUp({ uid, level }) {
  const [shown, setShown] = useState(null);
  const btn = useRef(null);
  useEffect(() => {
    if (!uid || !level) return undefined;
    const key = `dsa-top-level-${uid}`; let seen = 0;
    try { seen = Number(localStorage.getItem(key)) || 0; if (level > seen) localStorage.setItem(key, String(level)); } catch (e) { return undefined; }
    if (!seen || level <= seen) return undefined; // first visit on this device only records the level
    const t = setTimeout(() => { setShown(level); celebrate(); }, 1500); // lets the solve result land first
    return () => clearTimeout(t);
  }, [uid, level]);
  useEffect(() => {
    if (!shown) return undefined;
    const back = document.activeElement; if (btn.current) btn.current.focus();
    const key = (e) => { if (e.key === 'Escape') setShown(null); if (e.key === 'Tab') e.preventDefault(); };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); if (back && back.focus) back.focus(); };
  }, [shown]);
  if (!shown) return null;
  return (
    <div className="gf-rank" role="dialog" aria-modal="true" aria-labelledby="gf-rank-title">
      <div className="gf-rays" aria-hidden="true" />
      <div className="gf-rank-in">
        <div className="gf-badge" aria-hidden="true">{shown}</div>
        <small>Level {shown} reached</small>
        <h2 id="gf-rank-title">{RANKS[Math.min(shown, 5)]}</h2>
        <button type="button" ref={btn} onClick={() => setShown(null)}>Keep going</button>
      </div>
    </div>
  );
}

// ─── Numbers that count up ────────────────────────────────────────────────────
export function CountUp({ value, ms = 1000 }) {
  const [n, setN] = useState(calmMotion() ? value : 0);
  useEffect(() => {
    if (calmMotion()) { setN(value); return undefined; }
    let raf = 0; const t0 = performance.now();
    const step = (now) => { const k = Math.min(1, Math.max(0, (now - t0) / ms)); setN(Math.round(value * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{n}</span>;
}

// ─── Streak flame: bigger and hotter at 3, 7, 14 and 30 days ──────────────────
export function StreakFlame({ days = 0, size = 18 }) {
  const tier = [1, 3, 7, 14, 30].filter((d) => days >= d).length;
  const outer = ['#5f6d82', '#ff9a4d', '#ff8a3d', '#ff6a2b', '#ff4d4d', '#8b7bff'][tier], inner = ['#7c889c', '#ffd08a', '#ffd36a', '#ffe08a', '#fff0b0', '#d8f3ff'][tier];
  const px = size * (1 + tier * 0.12);
  return (
    <svg className={`gf-flame t${tier}`} width={px} height={px} viewBox="0 0 24 24" aria-hidden="true" style={{ color: outer }}>
      <path fill={outer} d="M12 22.5c4.6 0 7.4-3 7.4-7 0-4.7-4.2-6.6-4.7-11.5-2.7 1.6-4.2 4.1-4.2 6.6-1.1-.6-1.9-1.8-2.1-3.1C6.2 9.5 4.6 12 4.6 15.5c0 4 2.8 7 7.4 7Z" />
      <path className="in" fill={inner} d="M12 21c2.3 0 3.8-1.5 3.8-3.7 0-2.4-2.1-3.4-2.4-5.8-2.4 1.4-5.2 3-5.2 5.9C8.200 19.500 9.700 21 12 21Z" />
    </svg>
  );
}

export default function GameFeel({ user, level }) {
  const { pathname } = useLocation();
  const zone = user ? zoneOf(pathname) : 'focus';
  useLayoutEffect(() => { document.documentElement.dataset.zone = zone; }, [zone]);
  return (
    <>
      {zone !== 'focus' && <Atmosphere key={zone} zone={zone} />}
      <Burst /><Doorway /><RankUp uid={user?.uid} level={level} />
    </>
  );
}
