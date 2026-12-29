import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Finish, Say, pick, play, useLater } from './kit';

// Binary Search. Your phone rings behind one of 1,000 doors and has 10% battery, so 10 knocks.
// Every answer makes the wrong part of the building fall down.

const COLS = 40, ROWS = 25, TOTAL = COLS * ROWS;
const RUDE = ['Also, your ringtone is terrible.', 'It has been ringing since lunch.', 'Your mother called. We spoke.', 'I was asleep. It is Monday.', 'Please take it. Please.', 'You have 14 missed calls. All from you.', 'Are you wearing socks in my hallway?', 'My dog now sings along.'];

// Window lights are fixed per door, so the building does not flicker between draws
const LIGHT = Array.from({ length: TOTAL }, (_, i) => ((i * 7919) % 13 < 4 ? '#ffd98a' : (i * 104729) % 11 < 2 ? '#ff9f5a' : '#2b3a6b'));

function Building({ lo, hi, at, found, onPick }) {
  const ref = useRef(null), falls = useRef([]), last = useRef([1, TOTAL]), raf = useRef(0), draw = useRef(() => {});
  draw.current = () => {
    const cv = ref.current; if (!cv) return false;
    const c = cv.getContext('2d'), w = cv.width, h = cv.height, cw = w / COLS, rh = h / ROWS;
    c.clearRect(0, 0, w, h);
    const box = (n, x, y, a = 1, r = 0) => { c.save(); c.globalAlpha = a; c.translate(x + cw / 2, y + rh / 2); c.rotate(r); c.fillStyle = '#16204a'; c.fillRect(-cw / 2, -rh / 2, cw + 0.6, rh + 0.6); c.fillStyle = LIGHT[n - 1]; c.fillRect(-cw * 0.28, -rh * 0.3, cw * 0.56, rh * 0.6); c.restore(); };
    for (let n = lo; n <= hi; n += 1) box(n, ((n - 1) % COLS) * cw, h - (Math.floor((n - 1) / COLS) + 1) * rh);
    const now = performance.now();
    falls.current = falls.current.filter((f) => now - f.t < 1100);
    falls.current.forEach((f) => { const t = Math.max(0, (now - f.t - f.d) / 1000); box(f.n, f.x + f.vx * t * w, f.y + 1.9 * t * t * h, Math.max(0, 1 - t * 1.1), f.vr * t); });
    const mark = (n, col) => { const x = ((n - 1) % COLS) * cw, y = h - (Math.floor((n - 1) / COLS) + 1) * rh, p = cw * 0.35; c.fillStyle = col; c.shadowColor = col; c.shadowBlur = cw * 1.6; c.fillRect(x - p, y - p, cw + p * 2, rh + p * 2); c.shadowBlur = 0; };
    if (at) mark(at, found ? '#5dffb0' : '#ff7a45');
    return falls.current.length > 0;
  };
  useEffect(() => {
    const cv = ref.current, [a, b] = last.current, w = cv.width, h = cv.height, cw = w / COLS, rh = h / ROWS, t = performance.now();
    if (lo < a || hi > b) falls.current = [];
    const gone = [];
    for (let n = a; n < lo; n += 1) gone.push(n);
    for (let n = hi + 1; n <= b; n += 1) gone.push(n);
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) gone.forEach((n) => falls.current.push({ n, t, d: Math.random() * 160, x: ((n - 1) % COLS) * cw, y: h - (Math.floor((n - 1) / COLS) + 1) * rh, vx: (Math.random() - 0.5) * 0.5, vr: (Math.random() - 0.5) * 9 }));
    last.current = [lo, hi];
    const loop = () => { if (draw.current()) raf.current = requestAnimationFrame(loop); };
    cancelAnimationFrame(raf.current); loop();
    return () => cancelAnimationFrame(raf.current);
  }, [lo, hi, at, found]);
  const tap = (e) => {
    if (!onPick) return;
    const r = ref.current.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * COLS), y = Math.floor((1 - (e.clientY - r.top) / r.height) * ROWS);
    onPick(Math.min(hi, Math.max(lo, y * COLS + x + 1)));
  };
  return <canvas ref={ref} width={800} height={560} className="om-tower" onPointerDown={tap} aria-hidden="true" />;
}

export default function PhoneHunt({ onGo, onAgain }) {
  const later = useLater();
  const phone = useMemo(() => 420 + Math.floor(Math.random() * 480), []);
  const [step, setStep] = useState('walk');       // walk | aha | hunt | dead | found | end
  const [lo, setLo] = useState(1);
  const [hi, setHi] = useState(TOTAL);
  const [at, setAt] = useState(1);
  const [knocks, setKnocks] = useState(0);
  const [best, setBest] = useState(0);            // most doors removed by one knock
  const [say, setSay] = useState(['shock', 'You lost your phone. It is ringing behind one of 1,000 doors, and it has 10% battery. One knock uses 1%. Start at door 1?']);
  const battery = 10 - knocks, left = hi - lo + 1, mid = Math.floor((lo + hi) / 2);

  useEffect(() => { if (step !== 'hunt' && step !== 'walk') return undefined; const t = setInterval(() => play('ring'), 4200); return () => clearInterval(t); }, [step]);

  const walk = () => {
    const n = knocks + 1; play('no'); setKnocks(n); setLo(n + 1); setAt(n + 1);
    setSay(['awkward', `Door ${n}: “Not here. Higher door. ${RUDE[n - 1]}”`]);
    if (n === 4) later(() => { setStep('aha'); setSay(['grin', 'Four knocks, four doors gone, 996 left. But listen: every neighbour also told you which way to go. You wasted that.']); }, 1500);
  };
  const start = () => { play('tap'); setStep('hunt'); setLo(1); setHi(TOTAL); setAt(1); setKnocks(0); setBest(0); setSay(['happy', 'New plan, fresh 10%. The doors are in order, so knock anywhere you like. Tap the building or drag the slider.']); };

  const knock = useCallback(() => {
    if (step !== 'hunt') return;
    const n = knocks + 1; setKnocks(n);
    if (at === phone) { play('win'); setStep('found'); setSay(['love', `Door ${at}: “FINALLY.” ${n} knock${n > 1 ? 's' : ''}, ${10 - n}% left. It was you calling yourself.`]); later(() => setStep('end'), 3000); return; }
    const up = phone > at, gone = up ? at - lo + 1 : hi - at + 1, nlo = up ? at + 1 : lo, nhi = up ? hi : at - 1;
    play('fall'); setLo(nlo); setHi(nhi); setBest((b) => Math.max(b, gone)); setAt(Math.min(nhi, Math.max(nlo, up ? nlo : nhi)));
    if (n >= 10) { setStep('dead'); setSay(['sad', `The phone died with ${nhi - nlo + 1} doors left. It was behind door ${phone}. It died waiting.`]); return; }
    const small = gone < left * 0.25 && left > 12;
    setSay([small ? 'awkward' : 'happy', `Door ${at}: “${up ? 'Higher' : 'Lower'} door.${small ? '' : ` ${pick(RUDE)}`}” ${small ? 'Only ' : ''}${gone} door${gone === 1 ? '' : 's'} gone.${small ? ' Which knock removes the most, whatever they answer?' : ''}`]);
  }, [step, knocks, at, phone, lo, hi, left, later]);

  if (step === 'end') {
    return (
      <Finish
        before={[phone, 'knocks if you go door by door']}
        after={[knocks, `knocks your way. One of them deleted ${best} doors`]}
        rule="If things are in order, ask the middle and delete half."
        words={[['The doors in order', 'a sorted array'], ['The door you knock on', 'mid = (left + right) // 2'], ['“Higher” or “lower”', 'compare nums[mid] with target'], ['The doors still standing', 'left to right, the part you still search']]}
        next="1,000 doors need at most 10 knocks. 1,000,000 doors need only 20."
        onGo={onGo} onAgain={onAgain}
      />
    );
  }

  return (
    <div className="om-story om-night">
      <div className="om-stage">
        <div className="om-moon" />
        <div className={`om-batt${battery <= 3 ? ' low' : ''}`} aria-label={`Battery ${battery} percent`}><i style={{ width: `${battery * 10}%` }} /><b>{battery}%</b></div>
        <div className="om-left"><b>{left.toLocaleString('en-IN')}</b> door{left === 1 ? '' : 's'} left</div>
        <Building lo={lo} hi={hi} at={at} found={step === 'found'} onPick={step === 'hunt' ? (n) => { play('tap'); setAt(n); } : undefined} />
      </div>
      <Say mood={say[0]}>{say[1]}</Say>
      {step === 'walk' && <div className="om-row"><button type="button" className="om-btn" disabled={knocks >= 4} onClick={walk}>Knock on door {knocks + 1}</button></div>}
      {step === 'aha' && <div className="om-row"><button type="button" className="om-btn" onClick={start}>Let me knock anywhere</button></div>}
      {step === 'hunt' && (
        <div className="om-hunt">
          <input type="range" min={lo} max={hi} value={at} disabled={lo === hi} onChange={(e) => setAt(+e.target.value)} aria-label="Choose a door" />
          <div className="om-ends"><span>{lo}</span><span>{hi}</span></div>
          <div className="om-row"><button type="button" className="om-btn" onClick={knock}>Knock on door {at}</button>{knocks >= 2 && left > 2 && <button type="button" className="om-btn ghost" onClick={() => { play('tap'); setAt(mid); }}>Go to the middle</button>}</div>
        </div>
      )}
      {step === 'dead' && <div className="om-row"><button type="button" className="om-btn" onClick={start}>Charge it and try again</button></div>}
    </div>
  );
}
