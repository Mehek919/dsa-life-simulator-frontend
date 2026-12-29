import React, { useMemo, useState } from 'react';
import { Confetti, Eyes, Finish, Mouth, Say, pick, play, shuffle, useLater } from './kit';

// Two Sum. Guests wear paper bags, so you meet them the way a computer does: one look at a time.
// You start to remember numbers by yourself. That memory is the hash map.

const LOOKS = [
  ['#f0c3a0', '#2fb8ac', '#2b1b12', 0], ['#8d5a3b', '#ffb627', '#14100e', 1], ['#d99e78', '#5b8def', '#7a3b16', 2], ['#6b4129', '#f26bb0', '#0f0b0a', 3],
  ['#f3d0b5', '#7bc950', '#c9761f', 1], ['#b57650', '#ff7f50', '#231710', 2], ['#e4b08c', '#a06cd5', '#111', 0], ['#7d4e33', '#4dd0e1', '#1c1210', 3],
];
const HAIR = [
  'M24 44c-3-24 10-32 26-32s29 8 26 32c-8-4-12-12-14-16-8 8-24 12-38 16z',
  'M20 62C14 26 28 10 50 10s36 16 30 52l-8 4c4-18 0-26-6-32-10 6-28 8-34 6-6 8-6 16-4 26z',
  'M22 42l4-24 10 8 6-14 10 11 10-12 4 14 11-5 1 22c-14-9-40-9-56 0z',
  'M22 46c-10-10 0-26 10-26 4-12 32-12 36 0 12 0 18 16 10 26-4-8-10-12-16-14-10 4-30 4-40 14z',
];
const BAD = {
  low: ['They talked about the weather. For two hours.', 'One of them asked for separate bills. For water.', 'He said "same" eleven times.', 'She brought her cousin. For safety.'],
  high: ['Too much. They are already fighting about the ceiling fan.', 'Too strong. They planned a wedding, then sued each other.', 'Too much chemistry. The table is on fire.', 'They both said "I am the main character".'],
};

function Guest({ look, n, bag, mood = 'happy', onClick, label, picked }) {
  const [skin, top, hair, h] = LOOKS[look % LOOKS.length];
  const body = (
    <svg viewBox="0 0 100 124" aria-hidden="true">
      <path d="M10 124c0-26 14-36 40-36s40 10 40 36z" fill={top} /><rect x="42" y="74" width="16" height="20" rx="7" fill={skin} />
      <circle cx="50" cy="50" r="27" fill={skin} /><path d={HAIR[h]} fill={hair} />
      <g transform="translate(50 50)"><Eyes mood={mood} gap={10} /></g><g transform="translate(50 63)"><Mouth mood={mood} /></g>
      <g className="om-num"><circle cx="50" cy="107" r="15" fill="#fff" /><text x="50" y="113.5" textAnchor="middle" fontSize="19" fontWeight="800" fill="#40102a">{bag ? '?' : n}</text></g>
      <g className={`om-bag${bag ? '' : ' off'}`}><path d="M17 12l6-6 6 6 7-6 7 6 7-6 7 6 7-6 7 6 6-6 6 6v66q-33 8-66 0z" fill="#d6a56b" /><path d="M17 12v66q8 2 14 3V9z" fill="#c08f56" /><circle cx="40" cy="44" r="6" fill="#3d2510" /><circle cx="62" cy="44" r="6" fill="#3d2510" /><circle cx="42" cy="42" r="2" fill="#fff" /><circle cx="64" cy="42" r="2" fill="#fff" /><path d="M42 62q9 6 18 0" stroke="#3d2510" strokeWidth="2.5" fill="none" strokeLinecap="round" /></g>
    </svg>
  );
  if (!onClick) return <div className="om-guest">{body}</div>;
  return <button type="button" className={`om-guest${picked ? ' up' : ''}`} onClick={onClick} aria-label={label}>{body}</button>;
}

// Different numbers from 1 to `max` where exactly one pair makes the target.
// `max` must be well above `size`, or no such crowd exists and this would never finish.
function makeCrowd(size, max) {
  for (;;) {
    const nums = shuffle(Array.from({ length: max }, (_, i) => i + 1)).slice(0, size), target = max - 1 + Math.floor(Math.random() * 4), pairs = [];
    nums.forEach((a, i) => nums.forEach((b, j) => { if (j > i && a + b === target) pairs.push([i, j]); }));
    if (pairs.length === 1) return { nums, target, pair: pairs[0] };
  }
}
// The second half of the pair walks in last
function makeQueue() {
  const c = makeCrowd(6, 9), [i, j] = c.pair, rest = shuffle(c.nums.filter((_, k) => k !== i && k !== j)).slice(0, 3);
  rest.splice(1 + Math.floor(Math.random() * 2), 0, c.nums[i]);
  return { target: c.target, nums: [...rest, c.nums[j]], first: c.nums[i] };
}

export default function LoveMachine({ onGo, onAgain }) {
  const later = useLater();
  const room = useMemo(() => makeCrowd(8, 15), []);
  const queue = useMemo(makeQueue, []);
  const [step, setStep] = useState('blind');      // blind | aha | door | love | end
  const [sel, setSel] = useState([]);
  const [busy, setBusy] = useState(false);
  const [dates, setDates] = useState(0);
  const [lucky, setLucky] = useState(false);
  const [book, setBook] = useState([]);
  const [at, setAt] = useState(0);
  const [oops, setOops] = useState(null);
  const [say, setSay] = useState(['happy', `Welcome to Love at First Sum. Two people fall in love only if their numbers add up to ${room.target}. Tap any two.`]);

  const meet = (i) => {
    if (busy || sel.includes(i)) return;
    play('tap');
    if (sel.length === 0) { setSel([i]); return; }
    const a = room.nums[sel[0]], b = room.nums[i], sum = a + b, n = dates + 1;
    setSel([sel[0], i]); setBusy(true); setDates(n);
    if (sum === room.target) {
      later(() => { play('yes'); setLucky(true); setSay(['love', `${a} + ${b} = ${sum}. Love! On date ${n}. That was luck, and I need this to work for 10,000 people.`]); later(() => setStep('aha'), 2600); }, 420);
      return;
    }
    later(() => { play('no'); setSay(['awkward', `${a} + ${b} = ${sum}, not ${room.target}. ${pick(sum < room.target ? BAD.low : BAD.high)}`]); }, 420);
    later(() => { setSel([]); setBusy(false); if (n >= 4) { setStep('aha'); setSay(['grin', 'Admit it. You stopped guessing and started remembering who had which number.']); } }, 2500);
  };

  const guest = queue.nums[at], need = queue.target - (guest || 0), here = book.some((x) => x.n === need);
  const wrong = (key, text) => { play('no'); setOops(key); setSay(['awkward', text]); later(() => setOops(null), 500); };
  const write = () => {
    if (step !== 'door') return;
    if (here) { wrong('book', `Look again. The ${need} is already in your notebook. Do not ruin this for them.`); return; }
    play('write'); setBook((x) => [...x, { n: guest, seat: at, look: at + 2 }]); setAt(at + 1);
    setSay(['happy', [`Good. ${guest} is in the book. Next!`, `Written. ${guest} can wait and eat snacks.`, `${guest} noted. One look, no awkward dinner.`][at % 3]]);
  };
  const match = (n) => {
    if (step !== 'door') return;
    if (n !== need) { wrong(n, `${guest} + ${n} = ${guest + n}. We need ${queue.target}. I respect the confidence.`); return; }
    play('win'); setStep('love'); setSay(['love', `${n} + ${guest} = ${queue.target}. Nobody dated a stranger. Nobody cried. Well, I did.`]);
    later(() => setStep('end'), 3000);
  };

  if (step === 'end') {
    return (
      <Finish
        before={[dates, lucky ? 'blind dates, and one lucky guess' : `blind dates, no love. Up to 28 for just 8 people`]}
        after={[queue.nums.length, 'people at the door, each looked at once']}
        rule="Don't search the room. Ask if your partner already walked in."
        words={[['The guests', 'the array, nums'], ['The love number', 'target'], ['“My soulmate is a…”', 'target - num'], ['The notebook', 'a hash map: number → seat'], ['The seats you hand over', 'the two indexes you return']]}
        next="For 10,000 people, blind dates could mean 49,995,000 dinners. The notebook needs 10,000 looks."
        onGo={onGo} onAgain={onAgain}
      />
    );
  }

  return (
    <div className="om-story om-love">
      <div className="om-stage">
        <div className="om-curtain l" /><div className="om-curtain r" />
        <div className="om-target">Love number <b>{step === 'blind' || step === 'aha' ? room.target : queue.target}</b></div>
        {(step === 'blind' || step === 'aha') && (
          <div className="om-room">{room.nums.map((n, i) => <Guest key={i} look={i} n={n} bag={!sel.includes(i)} picked={sel.includes(i)} mood={sel.length === 2 ? (busy && lucky ? 'love' : 'awkward') : 'happy'} onClick={step === 'blind' ? () => meet(i) : undefined} label={`Guest ${i + 1}`} />)}</div>
        )}
        {(step === 'door' || step === 'love') && (
          <div className="om-door">
            {step === 'love' && <div className="om-guest-in"><Guest look={(book.find((x) => x.n === need) || {}).look || 0} n={need} mood="love" /></div>}
            <div className="om-guest-in" key={at}><Guest look={at + 2} n={guest} mood={step === 'love' ? 'love' : 'happy'} /></div>
            {step === 'door' && <p className="om-bubble" key={`b${at}`}>{at < 2 ? <>I am a {guest}. My soulmate is a <b>{need}</b>, because {queue.target} − {guest} = {need}.</> : <>I am a {guest}. Who is my soulmate? You do the maths.</>}</p>}
            {step === 'love' && <Confetti colors={['#ff3d6e', '#ffd166', '#fff', '#ff8fab']} />}
          </div>
        )}
      </div>
      <Say mood={say[0]}>{say[1]}</Say>
      {step === 'blind' && <p className="om-hint">Dates so far: {dates}</p>}
      {step === 'aha' && <div className="om-row"><button type="button" className="om-btn" onClick={() => { play('write'); setStep('door'); setSay(['happy', `New night, love number ${queue.target}. Take this notebook. Is the soulmate already in it? If not, write the guest down.`]); }}>Give me a notebook</button></div>}
      {(step === 'door' || step === 'love') && (
        <div className={`om-book${oops === 'book' ? ' shake' : ''}`}>
          <span className="om-book-t">Your notebook</span>
          <div className="om-book-l">
            {book.length === 0 && <em>Empty. Like my evenings.</em>}
            {book.map((x) => <button type="button" key={x.n} disabled={step === 'love'} className={`${oops === x.n ? 'shake' : ''}${step === 'love' && x.n === need ? ' hit' : ''}`} onClick={() => match(x.n)}><b>{x.n}</b><small>seat {x.seat}</small></button>)}
          </div>
          <button type="button" className="om-btn dark" disabled={step === 'love'} onClick={write}>Not here. Write {guest} down</button>
        </div>
      )}
    </div>
  );
}
