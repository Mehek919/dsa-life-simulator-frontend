import React, { Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Confetti, Laura, sound } from './kit';
import { MINUTES, markSeen } from './minutes';
import './OneMinute.css';

// /play: one story that anybody can try, without an account. This is the page to share in videos and messages.
const PLAY_ID = 'ms-two-sum';
export function PlayPage({ user, log = () => {} }) {
  const [over, setOver] = useState(false);
  useEffect(() => { document.title = 'Play a 1 minute game | DSA Life Simulator'; log('play_open'); }, [log]);
  if (!over) return <OneMinute id={PLAY_ID} onDone={() => { log('play_done'); setOver(true); }} />;
  return (
    <main className="om love">
      <Confetti colors={['#ff3d6e', '#ffd166', '#fff', '#ff8fab']} />
      <div className="om-finish">
        <div style={{ width: 130, margin: '0 auto' }}><Laura mood="grin" /></div>
        <h2>That was a real interview question.</h2>
        <p className="om-next">It is called Two Sum, and you just met the trick behind it. Now write it in code, and Laura will only judge you a little.</p>
        <div className="om-row">
          <Link className="om-btn" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }} onClick={() => log('play_signin')} to={user ? `/roadmap-solve/${PLAY_ID}` : '/'}>{user ? 'Write the code' : 'Write the code, free'}</Link>
          <button type="button" className="om-btn ghost" onClick={() => setOver(false)}>Play again</button>
        </div>
      </div>
    </main>
  );
}

// One Minute: a tiny game before a roadmap problem. The player does the job by hand, finds the trick, then codes it.
export default function OneMinute({ id, onDone }) {
  const [round, setRound] = useState(0);
  const [loud, setLoud] = useState(sound.on);
  const m = MINUTES[id];
  useEffect(() => { document.querySelector('.om')?.scrollTo?.(0, 0); }, [id, round]);
  if (!m) return null;
  const done = () => { markSeen(id); onDone(); };
  return (
    <main className={`om ${m.mood}`}>
      <header className="om-top">
        <h1>{m.title}</h1>
        <button type="button" onClick={() => { sound.on = !loud; setLoud(!loud); }} aria-pressed={loud}>Sound {loud ? 'on' : 'off'}</button>
        <button type="button" onClick={done}>Skip</button>
      </header>
      <Suspense fallback={<p className="om-hint">Setting the stage...</p>}>
        <m.Story key={`${id}${round}`} onGo={done} onAgain={() => setRound((r) => r + 1)} />
      </Suspense>
    </main>
  );
}
