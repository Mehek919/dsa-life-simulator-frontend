import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Confetti, Finish, Say, pick, play, useLater } from './kit';

// Valid Parentheses. A duck gets dressed and undressed: every opening bracket goes on, every closing bracket comes off.
// You cannot take a sock off while the shoe is on. That is the whole stack.

const WEAR = { '(': { name: 'sock', c: '#ff5d73', d: '#ffd0d6' }, '[': { name: 'shoe', c: '#3a6ff7', d: '#fff' }, '{': { name: 'boot', c: '#f2b705', d: '#8a5b00' } };
const OPEN = { ')': '(', ']': '[', '}': '{' };
const TRAP = '([)]';
const ROUNDS = [
  ['([{}])', '{[()]}', '[({})]'],      // fine
  ['{(})', '[{(]', '({[)'],            // wrong item on top
  ['([]', '{()', '[{}'],               // something is still on
];
const STUCK = ['I am pulling. The leg is coming off instead.', 'That is not how feet work.', 'Quack. Ow. Quack.'];

// One foot, and everything on it. Each new thing is bigger and sits lower, so you can see what is underneath.
function Foot({ pile, pull }) {
  return (
    <g>
      <path d="M150 150v92" stroke="#ff9a2e" strokeWidth="13" strokeLinecap="round" />
      <path d="M150 238l-14 24h62q-6-15-20-15t-28-9z" fill="#ff9a2e" />
      {pile.map((ch, i) => {
        const w = WEAR[ch], g = i * 9, cuff = 176 + i * 17, stuck = pull === i;
        return (
          <g key={`${i}${ch}`} className={`om-wear${stuck ? ' stuck' : ''}`}>
            <path d={`M${136 - g} ${cuff}H${164 + g}V236q30 0 ${42 + g} 18 2 ${10 + g} -6 ${12 + g}H${136 - g}q-6 0-6-8z`} fill={w.c} stroke="#0b3b46" strokeWidth="3" strokeLinejoin="round" />
            <rect x={132 - g} y={cuff - 2} width={36 + g * 2} height="11" rx="5.5" fill={w.d} stroke="#0b3b46" strokeWidth="3" />
            {ch === '[' && <path d={`M${168 + g} 246l14 5M${160 + g} 254l14 5`} stroke="#fff" strokeWidth="4" strokeLinecap="round" />}
          </g>
        );
      })}
    </g>
  );
}

function Duck({ pile, pull, mood, swim }) {
  return (
    <svg className={`om-duck${swim ? ' swim' : ''}${pull != null ? ' pulling' : ''}`} viewBox="0 0 300 290" aria-hidden="true">
      <path d="M118 150v92l-14 20h40" stroke="#e07f14" strokeWidth="11" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={swim ? 0 : 1} />
      {!swim && <Foot pile={pile} pull={pull} />}
      <path d="M52 112q-18-8-26-24 26-2 40 10 30-10 70-6 62 0 60 38-4 42-68 42-70 0-76-60z" fill="#fff" stroke="#0b3b46" strokeWidth="4" strokeLinejoin="round" />
      <path className="om-wing" d="M92 112q38-10 58 6-10 32-42 28-18-8-16-34z" fill="#dff3f6" stroke="#0b3b46" strokeWidth="4" strokeLinejoin="round" />
      <path d="M168 112q-8-34 4-52a34 34 0 1 1 46 34q-12 10-10 30z" fill="#fff" stroke="#0b3b46" strokeWidth="4" strokeLinejoin="round" />
      <path d="M170 100q18 9 38 2" stroke="#fff" strokeWidth="8" fill="none" />
      <path d={mood === 'shock' ? 'M226 56q28-10 36 4-4 8-22 8 12 2 12 10-16 8-28-6z' : 'M226 58q34-4 38 8-10 12-40 6z'} fill="#ff9a2e" stroke="#0b3b46" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="208" cy="54" r={mood === 'shock' ? 8 : 5.5} fill="#0b3b46" /><circle cx="210" cy="52" r="2" fill="#fff" />
      <path d={mood === 'shock' ? 'M196 38l18 6' : 'M198 40q8-5 16 0'} stroke="#0b3b46" strokeWidth="4" strokeLinecap="round" fill="none" />
      <g><path d="M172 40q20-32 52-16l-6 8q-20-6-44 14z" fill="#ff5d73" stroke="#0b3b46" strokeWidth="4" strokeLinejoin="round" /><circle cx="192" cy="27" r="3.5" fill="#fff" /><circle cx="208" cy="23" r="3.5" fill="#fff" /></g>
      {swim && <g><ellipse cx="124" cy="164" rx="98" ry="22" fill="#ffd23f" stroke="#0b3b46" strokeWidth="4" /><ellipse cx="124" cy="158" rx="70" ry="10" fill="#e8a800" /></g>}
    </svg>
  );
}

const nameOf = (ch) => (WEAR[ch] || WEAR[OPEN[ch]]).name;

export default function DuckSocks({ onGo, onAgain }) {
  const later = useLater();
  const rounds = useMemo(() => ROUNDS.map(pick), []);
  const [step, setStep] = useState('trap');       // trap | show | aha | run | end
  const [round, setRound] = useState(0);
  const [pos, setPos] = useState(0);
  const [pile, setPile] = useState([]);
  const [pull, setPull] = useState(null);
  const [mood, setMood] = useState('happy');
  const [swim, setSwim] = useState(false);
  const [wait, setWait] = useState(false);        // the player must decide
  const [over, setOver] = useState(false);        // this round is decided, so nothing can be tapped until the next one
  const asked = useRef(false);                    // one answer per question, however fast they tap
  const [slips, setSlips] = useState(0);
  const [say, setSay] = useState(['happy', 'This is Gerald. He wants to swim, but the pool says bare feet only. One sock on, one shoe on, one sock off, one shoe off. Can he do it?']);

  const text = step === 'run' ? rounds[round] : TRAP;
  const ch = text[pos];

  // The trap: watch the counting idea fail
  const guess = (yes) => {
    play('tap'); setStep('show'); setSay(['flat', yes ? 'Two on, two off. Looks fair. Let us watch.' : 'Suspicious of a duck. Smart. Let us watch.']);
    later(() => { play('tap'); setPile(['(']); setPos(1); }, 700);
    later(() => { play('tap'); setPile(['(', '[']); setPos(2); }, 1400);
    later(() => { play('quack'); setPull(0); setMood('shock'); setSay(['shock', 'The sock is INSIDE the shoe, Gerald.']); }, 2300);
    later(() => { setPull(null); setStep('aha'); setSay(['grin', 'So counting is not enough. Only the last thing he put on can come off first.']); }, 4300);
  };

  const begin = (r) => {
    setRound(r); setStep('run'); setPos(0); setPile([]); setSwim(false); setMood('happy'); setWait(false); setPull(null); setOver(false);
    setSay(['happy', ['You are the changing room guard. Allow it, or stop him.', 'Next plan. He looks very sure of himself.', 'Last plan. Watch all the way to the end.'][r]]);
  };

  // Put things on by itself, stop at every "take off" and at the end
  useEffect(() => {
    if (step !== 'run' || over || wait) return undefined;
    const c = rounds[round][pos];
    const t = setTimeout(() => {
      if (c && WEAR[c]) { play('tap'); setPile((p) => [...p, c]); setPos((v) => v + 1); } else { asked.current = true; setWait(true); }
    }, c && WEAR[c] ? 560 : 260);
    return () => clearTimeout(t);
  }, [step, round, pos, wait, over, rounds]);

  const top = pile[pile.length - 1], ok = ch ? OPEN[ch] === top : pile.length === 0;
  const nextRound = (ms) => { setOver(true); later(() => { if (round === 2) setStep('end'); else begin(round + 1); }, ms); };
  const splash = () => { play('splash'); setPile([]); setSwim(true); setMood('happy'); setSay(['grin', 'Bare feet. In he goes. Beautiful form.']); nextRound(2300); };

  const decide = (allow) => {
    if (!asked.current) return;
    asked.current = false;
    setWait(false);
    if (allow && ok) {
      if (!ch) { splash(); return; }
      play('yes'); setPile((p) => p.slice(0, -1)); setPos(pos + 1); setSay(['happy', `The ${nameOf(ch)} was on top. Off it comes.`]); return;
    }
    if (!allow && !ok) {
      play('yes'); setMood('shock');
      setSay(['grin', ch ? `Correct! He wants the ${nameOf(ch)} off, but the ${nameOf(top)} is on top. Plan rejected.` : `Correct! He still has a ${nameOf(top)} on. Nobody swims in a ${nameOf(top)}.`]); nextRound(2600); return;
    }
    setSlips((n) => n + 1); play('quack'); setMood('shock');
    if (allow) {
      setPull(ch ? Math.max(0, pile.lastIndexOf(OPEN[ch])) : pile.length - 1);
      setSay(['shock', ch ? `${pick(STUCK)} The ${nameOf(top)} is on top, not the ${nameOf(ch)}.` : `He jumped in wearing a ${nameOf(top)}. The pool is closed forever.`]);
      later(() => setPull(null), 2300); nextRound(2600);
    } else {
      setSay(['awkward', ch ? `Look at the top: it is the ${nameOf(top)}. That one can come off. Try again.` : 'His feet are bare. Let the duck live. Try again.']);
      later(() => setMood('happy'), 900);
    }
  };

  if (step === 'end') {
    return (
      <Finish
        before={['2 on, 2 off', 'looked perfect. The duck disagreed']}
        after={[slips === 0 ? '3 of 3' : `${slips} splash${slips > 1 ? 'es' : ''}`, slips === 0 ? 'plans judged without a mistake' : 'you will not forget now']}
        rule="Last on, first off. And nobody swims in socks."
        words={[['Putting something on', 'push an opening bracket'], ['The thing on top', 'the top of the stack'], ['Taking it off', 'pop, only if the pair matches'], ['Bare feet at the end', 'the stack is empty, so it is valid']]}
        next="Every code editor does this to your brackets while you type. It just has fewer ducks."
        onGo={onGo} onAgain={onAgain}
      />
    );
  }

  return (
    <div className="om-story om-pool">
      <div className="om-stage">
        <div className="om-sun" /><div className="om-water" />
        <div className="om-plan" aria-label={`Plan: ${text}`}>{[...text].map((c, i) => <span key={`${step}${round}${i}`} className={`${i < pos ? 'done' : ''}${i === pos && (step === 'run' || step === 'show') ? ' now' : ''}`} style={{ '--k': (WEAR[c] || WEAR[OPEN[c]]).c }}><b>{c}</b><small>{nameOf(c)} {WEAR[c] ? 'on' : 'off'}</small></span>)}</div>
        <Duck pile={pile} pull={pull} mood={mood} swim={swim} />
        {swim && <Confetti colors={['#fff', '#7fe3ff', '#ffd23f']} />}
      </div>
      <Say mood={say[0]}>{say[1]}</Say>
      {step === 'trap' && <div className="om-row"><button type="button" className="om-btn" onClick={() => guess(true)}>Sure, he can</button><button type="button" className="om-btn" onClick={() => guess(false)}>No way</button></div>}
      {step === 'aha' && <div className="om-row"><button type="button" className="om-btn" onClick={() => { play('tap'); begin(0); }}>Let me guard the pool</button></div>}
      {step === 'run' && <div className="om-row"><button type="button" className="om-btn" disabled={!wait} onClick={() => decide(true)}>{ch ? `Allow: ${nameOf(ch)} off` : 'Let him swim'}</button><button type="button" className="om-btn stop" disabled={!wait} onClick={() => decide(false)}>{ch ? 'Stop him' : 'Stop, not yet'}</button></div>}
    </div>
  );
}
