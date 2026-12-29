import React, { Suspense, useEffect, useState } from 'react';
import { sound } from './kit';
import { MINUTES, markSeen } from './minutes';
import './OneMinute.css';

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
