import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import API_BASE from './config';
import { BackButton } from './components/MobileNav';
import './Contest.css';

// Everything on this page comes from GET /contests. If there is no contest, the page says so.

// Reads a date in any usual form: ISO text, milliseconds, or a Firestore timestamp.
const toMs = (value) => {
  if (value == null || value === '') return null;
  const seconds = value._seconds ?? value.seconds;
  const ms = seconds != null ? seconds * 1000 : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
};

const readContest = (c) => {
  const start = toMs(c.startTime ?? c.startsAt ?? c.startAt ?? c.start ?? c.startDate);
  const minutes = Number(c.durationMinutes ?? c.duration) || 0;
  const end = toMs(c.endTime ?? c.endsAt ?? c.endAt ?? c.end ?? c.endDate) ?? (start && minutes ? start + minutes * 60000 : null);
  const problems = c.problems ?? c.problemIds;
  return {
    id: String(c.id ?? c.contestId ?? c.title ?? start), title: c.title || c.name || 'Weekly Contest', description: c.description || '',
    start, end, problems: Array.isArray(problems) ? problems.length : Number(c.problemCount) || 0,
  };
};

// The clock decides the status, so a contest can never be "live" before it starts.
const statusOf = (c, now) => (now < c.start ? 'upcoming' : c.end && now >= c.end ? 'ended' : 'live');

const when = (ms) => new Date(ms).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
const lengthOf = (c) => {
  if (!c.end) return 'Not set';
  const min = Math.round((c.end - c.start) / 60000);
  return min >= 2880 ? `${Math.round(min / 1440)} days` : min > 180 ? `${Math.round(min / 60)} hours` : `${min} min`;
};

function Clock({ ms, label }) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const parts = [['days', Math.floor(total / 86400)], ['hours', Math.floor(total / 3600) % 24], ['mins', Math.floor(total / 60) % 60], ['secs', total % 60]];
  return (
    <div className="ct-clock" role="img" aria-label={`${label}: ${parts.map(([name, n]) => `${n} ${name}`).join(' ')}`}>
      {parts.map(([name, n], i) => (
        <React.Fragment key={name}>
          {i > 0 && <div className="ct-colon">:</div>}
          <div className={`ct-unit${name === 'secs' ? ' s' : ''}`}>
            <div className="ct-digits">
              {String(n).padStart(2, '0').split('').map((d, k) => <div className="ct-dg" key={k}><span key={d}>{d}</span></div>)}
            </div>
            <small>{name}</small>
          </div>
        </React.Fragment>
      ))}
    </div>
  );
}

export default function WeeklyContest() {
  const navigate = useNavigate();
  const { contestId } = useParams();
  const [contests, setContests] = useState(null); // null while loading
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now());
  const gateHost = useRef(null);
  const [gate, setGate] = useState(null);

  const load = useCallback(async () => {
    setFailed(false); setContests(null);
    try {
      const { data } = await axios.get(`${API_BASE}/contests`);
      setContests((Array.isArray(data?.contests) ? data.contests : []).map(readContest).filter((c) => c.start).sort((a, b) => a.start - b.start));
    } catch (e) {
      console.error('Contests could not be loaded:', e);
      setFailed(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);

  // ── The 3D gate ──
  useEffect(() => {
    let dead = false, made = null;
    import('./ContestScene').then((m) => {
      if (dead || !gateHost.current) return;
      made = m.mountGate(gateHost.current); setGate(made);
    }).catch((e) => console.warn('Contest 3D unavailable:', e));
    return () => { dead = true; if (made) made.destroy(); };
  }, []);

  const list = contests || [];
  const withStatus = (s) => list.filter((c) => statusOf(c, now) === s);
  const contest = (contestId && list.find((c) => c.id === contestId)) || withStatus('live')[0] || withStatus('upcoming')[0] || null;
  const status = contest ? statusOf(contest, now) : null;
  const ended = withStatus('ended').reverse();
  const target = status === 'upcoming' ? contest.start : status === 'live' ? contest.end : null;
  const left = target ? target - now : 0;

  useEffect(() => { if (gate && status === 'upcoming') gate.setSeconds(Math.floor(left / 1000) % 60); }, [gate, status, left]);
  useEffect(() => { if (gate && status === 'live') gate.open(); }, [gate, status]);

  const kicker = failed ? 'NOT AVAILABLE' : !contests ? 'LOADING' : { live: 'LIVE NOW', upcoming: 'STARTS SOON', ended: 'ENDED' }[status] || 'NO CONTEST YET';
  const label = status === 'upcoming' && left > 86400000 ? 'UPCOMING' : kicker;

  return (
    <div className="ct">
      <div className="ct-page">
        <header className="ct-top">
          <BackButton to="/world" />
          <button className="ct-btn" type="button" onClick={() => navigate('/leaderboard')}>Open leaderboard</button>
        </header>

        <section className="ct-card ct-hero">
          <div className="ct-hleft">
            <div className={`ct-kicker${status === 'live' ? ' live' : ''}`}><i /> {label}</div>
            <h1>{contest ? contest.title : <>Weekly <span>Contest</span></>}</h1>

            {failed && <p role="alert">The contest list could not be loaded. Check your connection and try again.</p>}
            {!failed && !contests && <p role="status">Checking for the next contest…</p>}
            {!failed && contests && !contest && <p>No contest is scheduled right now. The next one will show up here with its start time and a countdown.</p>}
            {contest?.description && <p>{contest.description}</p>}

            {target && <Clock ms={left} label={status === 'live' ? 'Time left' : 'Starts in'} />}
            {contest && (
              <div className="ct-when">
                <b>{status === 'upcoming' ? 'Starts:' : status === 'live' ? 'Ends:' : 'Ended:'}</b> {status === 'upcoming' ? when(contest.start) : contest.end ? when(contest.end) : 'No end time set'}
              </div>
            )}

            <div className="ct-actions">
              {failed && <button className="ct-primary" onClick={load}>Try again</button>}
              {!failed && contests && status !== 'live' && <button className="ct-primary" onClick={() => navigate('/arena')}>Warm up in the Arena</button>}
              {!failed && contests && status !== 'live' && <button className="ct-secondary" type="button" onClick={() => navigate('/game')}>Solve a problem</button>}
            </div>
          </div>

          <div className="ct-hright">
            <div className="ct-gate" ref={gateHost} aria-hidden="true" />
            <div className={`ct-gatelabel${status === 'live' ? ' open' : ''}`}>{status === 'live' ? 'GATE OPEN' : 'GATE CLOSED'}</div>
          </div>
        </section>

        {(contest || ended.length > 0) && (
          <section className="ct-bento">
            {contest && (
              <article className="ct-card ct-b ct-full">
                <h2>Schedule</h2>
                <div className="ct-dates">
                  <div className="ct-date next"><small>Start</small><b>{when(contest.start)}</b></div>
                  <div className="ct-date"><small>End</small><b>{contest.end ? when(contest.end) : 'Not set'}</b></div>
                  <div className="ct-date"><small>Length</small><b>{lengthOf(contest)}</b></div>
                  <div className="ct-date"><small>Problems</small><b>{contest.problems || 'To be announced'}</b></div>
                </div>
              </article>
            )}
            {ended.length > 0 && (
              <article className="ct-card ct-b ct-full">
                <h2>Previous contests</h2>
                <div className="ct-past">
                  {ended.slice(0, 5).map((c) => (
                    <button key={c.id} className="ct-pastrow" type="button" onClick={() => navigate(`/contest/${encodeURIComponent(c.id)}`)}>
                      <span><b>{c.title}</b><small>{when(c.start)}</small></span>
                    </button>
                  ))}
                </div>
              </article>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
