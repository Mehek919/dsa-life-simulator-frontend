import React, { useEffect, useMemo, useRef, useState } from 'react';

// Shared pieces for the One Minute stories: sound, faces, Laura, confetti and the last card.

export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// Timers that stop by themselves when the story is closed
export function useLater() {
  const all = useRef(new Set());
  useEffect(() => { const s = all.current; return () => s.forEach(clearTimeout); }, []);
  return useRef((fn, ms) => { const t = setTimeout(() => { all.current.delete(t); fn(); }, ms); all.current.add(t); }).current;
}

// ─── Sound: small synth effects, nothing to download ─────────────────────────
let ctx = null;
export const sound = { on: true };
function tone(from, to, len, type = 'sine', vol = 0.18, wait = 0) {
  const t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
}
const FX = {
  tap: () => tone(420, 560, 0.07, 'triangle'),
  no: () => { tone(230, 150, 0.16, 'triangle', 0.24); tone(170, 110, 0.22, 'triangle', 0.2, 0.12); },
  yes: () => { tone(523, 523, 0.12, 'triangle'); tone(784, 784, 0.22, 'triangle', 0.18, 0.1); },
  write: () => [0, 0.05, 0.1].forEach((w) => tone(1400, 900, 0.04, 'square', 0.03, w)),
  quack: () => { tone(620, 380, 0.09, 'sawtooth', 0.1); tone(560, 330, 0.13, 'sawtooth', 0.1, 0.12); },
  splash: () => [0, 0.05, 0.1, 0.16].forEach((w, i) => tone(900 - i * 160, 200, 0.2, 'triangle', 0.12, w)),
  ring: () => [0, 0.09, 0.18, 0.27].forEach((w, i) => tone(i % 2 ? 1318 : 1046, i % 2 ? 1318 : 1046, 0.08, 'square', 0.05, w)),
  fall: () => { tone(300, 40, 0.5, 'sawtooth', 0.09); tone(90, 32, 0.5, 'sine', 0.3, 0.1); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, i === 3 ? 0.5 : 0.14, 'triangle', 0.2, i * 0.11)),
};
export function play(name) {
  if (!sound.on) return;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    FX[name]();
  } catch (e) { /* sound is a bonus */ }
}

// ─── Faces ───────────────────────────────────────────────────────────────────
const MOUTH = {
  happy: <path d="M-9 0Q0 10 9 0" />, flat: <path d="M-8 3H8" />, awkward: <path d="M-9 3q3-5 6 0t6 0 6 0" />,
  sad: <path d="M-8 6Q0-3 8 6" />, shock: <ellipse cy="4" rx="4.5" ry="6" fill="#3a1420" stroke="none" />,
  grin: <path d="M-10-1Q0 14 10-1Z" fill="#fff" />, love: <path d="M-10-1Q0 14 10-1Z" fill="#fff" />,
};
export function Eyes({ mood, gap = 11 }) {
  if (mood === 'love') return [-gap, gap].map((x) => <path key={x} className="om-beat" d={`M${x} 5l-6-6a3.6 3.6 0 0 1 6-4 3.6 3.6 0 0 1 6 4z`} fill="#ff3d6e" />);
  const r = mood === 'shock' ? 4.6 : 3.2;
  return [-gap, gap].map((x) => <circle key={x} className="om-blink" cx={x + (mood === 'awkward' ? 2.5 : 0)} cy="0" r={r} fill="#22151c" />);
}
export const Mouth = ({ mood }) => <g fill="none" stroke="#3a1420" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">{MOUTH[mood] || MOUTH.happy}</g>;

// Laura: the same hair, skin and jacket as on the mission screen
export function Laura({ mood = 'happy', talking }) {
  return (
    <svg className={`om-laura${talking ? ' talk' : ''}`} viewBox="0 0 120 130" aria-hidden="true">
      <path d="M14 130c2-26 18-36 46-36s44 10 46 36z" fill="#8d6be0" /><path d="M46 95l14 18 14-18-6-6H52z" fill="#fff" /><path d="M46 95l14 18-12 17-10-30zM74 95L60 113l12 17 10-30z" fill="#7654c9" />
      <rect x="51" y="80" width="18" height="18" rx="8" fill="#b37653" />
      <circle cx="60" cy="14" r="13" fill="#5a3c22" /><path d="M28 56c-4-30 12-42 32-42s36 12 32 42l-4 14H32z" fill="#6b4a2b" />
      <ellipse cx="60" cy="58" rx="27" ry="30" fill="#c68863" /><path d="M33 50c4-18 14-22 27-22s23 4 27 22c-10-3-14-10-17-14-8 8-22 12-37 14z" fill="#6b4a2b" />
      <g transform="translate(60 57)"><Eyes mood={mood} /></g><g transform="translate(60 73)"><Mouth mood={mood} /></g>
      <g fill="none" stroke="#4a2f1b" strokeWidth="2.6" strokeLinecap="round"><path d={mood === 'awkward' || mood === 'sad' ? 'M43 47l10-3M77 47l-10-3' : 'M43 46q6-5 11-2M77 46q-6-5-11-2'} /></g>
    </svg>
  );
}

export function Say({ mood, children }) {
  return (
    <div className="om-say">
      <Laura mood={mood} talking />
      <p key={String(children)} aria-live="polite">{children}</p>
    </div>
  );
}

export function Confetti({ colors }) {
  const bits = useMemo(() => Array.from({ length: 44 }, (_, i) => ({ left: Math.random() * 100, d: Math.random() * 0.7, s: 1.6 + Math.random() * 1.6, r: Math.random() * 720 - 360, c: colors[i % colors.length] })), [colors]);
  return <div className="om-confetti" aria-hidden="true">{bits.map((b, i) => <i key={i} style={{ left: `${b.left}%`, background: b.c, animationDelay: `${b.d}s`, animationDuration: `${b.s}s`, '--r': `${b.r}deg` }} />)}</div>;
}

// ─── The last card: what you did, the rule, and what each thing is called in code ─
export function Finish({ before, after, rule, words, next, onGo, onAgain }) {
  useEffect(() => { play('win'); }, []);
  const [open, setOpen] = useState(false);
  return (
    <div className="om-finish">
      <div className="om-score">
        <div className="slow"><b>{before[0]}</b><span>{before[1]}</span></div>
        <div className="fast"><b>{after[0]}</b><span>{after[1]}</span></div>
      </div>
      <h2>{rule}</h2>
      <button type="button" className="om-words-btn" aria-expanded={open} onClick={() => { play('tap'); setOpen((v) => !v); }}>{open ? 'Hide the code words' : 'What is this called in code?'}</button>
      {open && <dl className="om-words">{words.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}
      <p className="om-next">{next}</p>
      <div className="om-row"><button type="button" className="om-btn" onClick={onGo}>Teach the machine</button><button type="button" className="om-btn ghost" onClick={onAgain}>Play again</button></div>
    </div>
  );
}
