import React, { useEffect, useState, useRef, useCallback } from 'react';
import { BackButton } from './components/MobileNav';
import { CountUp, celebrate, calmMotion } from './components/GameFeel';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import axios from 'axios';
import API_BASE from './config';
import CodeEditor, { useIsPhone } from './CodeEditor';
import { Person } from './ArrivalScenes';
import { sameOutput } from './runner';
// ─────────────────────────────────────────────────────────────────────────────
// ATTEMPT REWARD TABLE
// attempt 1 → full XP/credits, no hints, no solution
// attempt 2 → 75% XP, hint 1 shown
// attempt 3 → 50% XP, hint 2 shown
// attempt 4 → 25% XP, all hints + FULL SOLUTION revealed
// attempt 5+ → 10% XP, solution always visible
// ─────────────────────────────────────────────────────────────────────────────
const ATTEMPT_CONFIG = [
  { attempt: 1, xpMult: 1.00, crMult: 1.00, hintsUnlocked: 0, solutionUnlocked: false, label: 'First Try',      color: '#3ddc97', badge: '⭐⭐⭐ Perfect Score'     },
  { attempt: 2, xpMult: 0.75, crMult: 0.75, hintsUnlocked: 1, solutionUnlocked: false, label: 'Second Try',     color: '#35c4e6', badge: '⭐⭐ Hint Used (-25%)'    },
  { attempt: 3, xpMult: 0.50, crMult: 0.50, hintsUnlocked: 2, solutionUnlocked: false, label: 'Third Try',      color: '#f2c14e', badge: '⭐ Struggled (-50%)'      },
  { attempt: 4, xpMult: 0.25, crMult: 0.25, hintsUnlocked: 99, solutionUnlocked: true, label: 'Solution Peek',  color: '#f97316', badge: 'Solution Revealed (-75%)' },
  { attempt: 5, xpMult: 0.10, crMult: 0.10, hintsUnlocked: 99, solutionUnlocked: true, label: 'Practice Mode',  color: '#ff6b6b', badge: 'Practice (-90%)'       },
];

function getAttemptConfig(attemptNumber) {
  if (attemptNumber <= 0) return ATTEMPT_CONFIG[0];
  if (attemptNumber >= ATTEMPT_CONFIG.length) return ATTEMPT_CONFIG[ATTEMPT_CONFIG.length - 1];
  return ATTEMPT_CONFIG[attemptNumber - 1];
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────
function StarRating({ stars, max = 3 }) {
  return (
    <div style={{ display: 'flex', gap: 4 }}>
      {Array.from({ length: max }).map((_, i) => (
        <motion.span key={i} initial={{ scale: 0, rotate: -180 }} animate={{ scale: 1, rotate: 0 }}
          transition={{ delay: i * 0.15, type: 'spring', stiffness: 200 }}
          style={{ fontSize: 22, color: i < stars ? '#f2c14e' : '#2a2a3a', filter: i < stars ? 'drop-shadow(0 0 6px #f2c14e)' : 'none' }}>★</motion.span>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ATTEMPT BADGE — shown before editor loads
// ─────────────────────────────────────────────────────────────────────────────
function AttemptBadge({ attemptNumber, config }) {
  return (
    <motion.div initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
      style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <div style={{ background: config.color + '22', border: `1px solid ${config.color}55`, borderRadius: 20, padding: '4px 14px', color: config.color, fontSize: 12, fontWeight: 700 }}>
        Attempt #{attemptNumber}
      </div>
      <div style={{ background: '#ffffff11', border: '1px solid #ffffff22', borderRadius: 20, padding: '4px 14px', color: '#a3acc2', fontSize: 12 }}>
        {config.badge}
      </div>
      {config.solutionUnlocked && (
        <div style={{ background: '#ff6b6b22', border: '1px solid #ff6b6b66', borderRadius: 20, padding: '4px 14px', color: '#ff6b6b', fontSize: 12, fontWeight: 700 }}>
          Solution Unlocked
        </div>
      )}
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// HINT PANEL — shown based on attempt number
// ─────────────────────────────────────────────────────────────────────────────
function HintPanel({ hints = [], hintsUnlocked, problemId, attemptNumber }) {
  const [open, setOpen] = useState(false);
  const [revealedCount, setRevealedCount] = useState(0);
  const available = Math.min(hintsUnlocked, hints.length);
  if (available === 0) return null;

  return (
    <div style={{ background: '#121828', border: '1px solid #35c4e633', borderRadius: 12, overflow: 'hidden', marginBottom: 8 }}>
      <button onClick={() => setOpen(o => !o)}
        style={{ width: '100%', background: 'none', border: 'none', padding: '10px 16px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: '#35c4e6', fontSize: 13, fontWeight: 700 }}>
          Hints Available ({available}/{hints.length})
        </span>
        <span style={{ color: '#35c4e6', fontSize: 12 }}>{open ? '▲' : '▼'}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }}
            style={{ overflow: 'hidden' }}>
            <div style={{ padding: '0 16px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {hints.slice(0, available).map((hint, i) => (
                <div key={i}>
                  {i < revealedCount ? (
                    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                      style={{ background: '#35c4e611', border: '1px solid #35c4e633', borderRadius: 8, padding: '8px 12px', color: '#c8e8f0', fontSize: 13 }}>
                      <span style={{ color: '#35c4e6', fontWeight: 700 }}>Hint {i + 1}: </span>{hint}
                    </motion.div>
                  ) : (
                    <button onClick={() => setRevealedCount(i + 1)}
                      style={{ background: '#ffffff08', border: '1px dashed #ffffff22', borderRadius: 8, padding: '8px 12px', cursor: 'pointer', color: '#a3acc2', fontSize: 12, width: '100%', textAlign: 'left' }}>
                      Click to reveal Hint {i + 1}
                    </button>
                  )}
                </div>
              ))}
              {available < hints.length && (
                <div style={{ color: '#a3acc2', fontSize: 11, textAlign: 'center', paddingTop: 4 }}>
                  {hints.length - available} more hint{hints.length - available > 1 ? 's' : ''} unlock on next attempt
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SOLUTION PANEL — shown only on attempt 4+
// ─────────────────────────────────────────────────────────────────────────────
function SolutionPanel({ solution, pattern, memoryHook, timeComplexity, spaceComplexity }) {
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  if (!solution && !pattern) return null;

  return (
    <div style={{ background: '#121828', border: '1px solid #ff6b6b33', borderRadius: 12, overflow: 'hidden', marginBottom: 8 }}>
      <button onClick={() => setOpen(o => !o)}
        style={{ width: '100%', background: 'none', border: 'none', padding: '10px 16px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: '#ff6b6b', fontSize: 13, fontWeight: 700 }}>
          Solution & Pattern (Attempt 4+ unlock)
        </span>
        <span style={{ color: '#ff6b6b', fontSize: 12 }}>{open ? '▲' : '▼'}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} style={{ overflow: 'hidden' }}>
            <div style={{ padding: '0 16px 16px' }}>
              {!confirmed ? (
                <div style={{ background: '#ff6b6b11', border: '1px solid #ff6b6b33', borderRadius: 8, padding: '12px', marginBottom: 8 }}>
                  <p style={{ color: '#ef9090', fontSize: 13, margin: '0 0 12px' }}>
                    Viewing the solution reduces your score. Companies can see when this was accessed. Are you sure?
                  </p>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => setConfirmed(true)}
                      style={{ background: '#ff6b6b22', border: '1px solid #ff6b6b66', borderRadius: 8, padding: '6px 16px', color: '#ff6b6b', cursor: 'pointer', fontSize: 12 }}>
                      Yes, show solution
                    </button>
                    <button onClick={() => setOpen(false)}
                      style={{ background: '#ffffff11', border: '1px solid #ffffff22', borderRadius: 8, padding: '6px 16px', color: '#a3acc2', cursor: 'pointer', fontSize: 12 }}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {/* Pattern */}
                  <div style={{ background: '#a78bfa11', border: '1px solid #a78bfa33', borderRadius: 8, padding: '10px 12px' }}>
                    <div style={{ color: '#a78bfa', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>Pattern</div>
                    <div style={{ color: '#d4b8f7', fontSize: 13 }}>{pattern}</div>
                  </div>
                  {/* Memory Hook */}
                  {memoryHook && (
                    <div style={{ background: '#35c4e611', border: '1px solid #35c4e633', borderRadius: 8, padding: '10px 12px' }}>
                      <div style={{ color: '#35c4e6', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>Memory Hook</div>
                      <div style={{ color: '#c8e8f0', fontSize: 13, lineHeight: 1.6 }}>{memoryHook}</div>
                    </div>
                  )}
                  {/* Complexity */}
                  <div style={{ display: 'flex', gap: 8 }}>
                    {timeComplexity && (
                      <div style={{ flex: 1, background: '#3ddc9711', border: '1px solid #3ddc9733', borderRadius: 8, padding: '8px 12px' }}>
                        <div style={{ color: '#3ddc97', fontSize: 10, fontWeight: 700 }}>TIME</div>
                        <div style={{ color: '#a8f0d8', fontSize: 13 }}>{timeComplexity}</div>
                      </div>
                    )}
                    {spaceComplexity && (
                      <div style={{ flex: 1, background: '#f2c14e11', border: '1px solid #f2c14e33', borderRadius: 8, padding: '8px 12px' }}>
                        <div style={{ color: '#f2c14e', fontSize: 10, fontWeight: 700 }}>SPACE</div>
                        <div style={{ color: '#fde68a', fontSize: 13 }}>{spaceComplexity}</div>
                      </div>
                    )}
                  </div>
                  {/* Solution code */}
                  {solution && (
                    <div>
                      <div style={{ color: '#ff6b6b', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', marginBottom: 6 }}>Reference Solution</div>
                      <pre style={{ background: '#0b0f1a', border: '1px solid #ff6b6b22', borderRadius: 8, padding: '12px', color: '#f0c060', fontSize: 12, overflow: 'auto', margin: 0, lineHeight: 1.6, maxHeight: 320 }}>
                        {solution}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// XP DECAY VISUAL
// ─────────────────────────────────────────────────────────────────────────────
function XPDecayBar({ attemptNumber, baseXP, baseCredits }) {
  const configs = ATTEMPT_CONFIG;
  return (
    <div style={{ background: '#121828', border: '1px solid #ffffff11', borderRadius: 12, padding: '12px 14px', marginBottom: 8 }}>
      <div style={{ color: '#a3acc2', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
        Reward Decay: Attempt #{attemptNumber}
      </div>
      <div style={{ display: 'flex', gap: 4, alignItems: 'flex-end' }}>
        {configs.map((cfg, i) => {
          const isActive = (attemptNumber - 1) === i;
          const isPast   = attemptNumber - 1 > i;
          const h = Math.max(cfg.xpMult * 48, 8);
          return (
            <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
              <div style={{ fontSize: 9, color: isActive ? cfg.color : isPast ? '#a3acc2' : '#a3acc2', fontWeight: 700 }}>
                {Math.round(cfg.xpMult * 100)}%
              </div>
              <div style={{
                width: '100%', height: h, borderRadius: 4,
                background: isActive ? cfg.color : isPast ? '#1a1a2a' : '#273148',
                border: isActive ? `1px solid ${cfg.color}` : '1px solid #2a2a3a',
                boxShadow: isActive ? `0 0 10px ${cfg.color}66` : 'none',
                transition: 'all 0.3s',
              }} />
              <div style={{ fontSize: 9, color: isActive ? cfg.color : '#a3acc2' }}>
                A{i + 1}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 8, display: 'flex', gap: 12 }}>
        <span style={{ color: '#a78bfa', fontSize: 12, fontWeight: 700 }}>
          +{Math.round(baseXP * getAttemptConfig(attemptNumber).xpMult)} XP
        </span>
        <span style={{ color: '#f2c14e', fontSize: 12, fontWeight: 700 }}>
          +{Math.round(baseCredits * getAttemptConfig(attemptNumber).crMult)} CR
        </span>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// LAURA: she talks with the player about this question from the moment it opens.
// Her first questions are built from the mission itself, so they appear at once.
// After that the backend (/problems/:id/talk) reads the player's answers and code.
// ─────────────────────────────────────────────────────────────────────────────
const LAURA = 'Laura Chen';
const HELLO = [
  'I drank three coffees for this, so let\'s go.',
  'Relax. I only bite people who don\'t test their code.',
  'No pressure. I am only watching everything you type.',
  'Good to see you. The last one blamed the compiler.',
];
const STEPS = [['understand', 'Understand'], ['plan', 'Plan'], ['code', 'Code'], ['test', 'Test']];
const readPref = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; } };
const savePref = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private window */ } };
const mix = (text) => [...String(text)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// Question 1: work out a small case by hand. The answer comes from the mission's own tests.
function caseQuestion(problem) {
  const flat = (v) => String(v).replace(/\s/g, '');
  const shown = new Set((problem.examples || []).map(ex => flat(ex.input)));
  const tests = (problem.testCases || []).filter(t => t?.input != null && t.expected != null && String(t.expected).length <= 40);
  const off = (t) => Math.abs(String(t.input).length - 36);
  const pick = tests.filter(t => String(t.input).length <= 64 && !/\d{4}/.test(t.input) && !shown.has(flat(t.input))).sort((a, b) => off(a) - off(b))[0];
  if (!pick) return null;
  const answer = String(pick.expected);
  const options = [answer];
  const add = (v) => { if (options.length < 3 && v !== '' && !options.some(o => sameOutput(o, v))) options.push(v); };
  tests.forEach(t => add(String(t.expected)));
  if (/^-?\d+$/.test(answer)) { add(String(Number(answer) + 1)); add(String(Number(answer) + 2)); }
  if (/^(true|false)$/i.test(answer)) add(/^true$/i.test(answer) ? 'false' : 'true');
  if (options.length < 2) return null;
  options.sort((a, b) => mix(a + pick.input) - mix(b + pick.input));
  return { step: 'understand', text: 'First, be the computer. What should your code return here?', code: String(pick.input), options, answer, right: 'Correct! You understood the question. Many people skip that part and regret it.', wrong: `Not this time. It is \`${answer}\`. Read the question once more and find out why. I'll wait.` };
}

// Question 2: read the limits, like in a real interview. Skipped when the answer is not clear cut.
function speedQuestion(problem) {
  const limit = (problem.constraints || []).map(c => String(c).match(/\.length\s*<=\s*(?:(\d+)\s*\*\s*)?(?:10\^(\d+)|(\d+))\b(?!\s*\*)/)).find(Boolean);
  if (!limit || problem.tags?.includes('Design')) return null;
  const n = Number(limit[1] || 1) * (limit[2] ? 10 ** Number(limit[2]) : Number(limit[3]));
  const slow = n >= 100000;
  if (!slow && (n > 3000 || n < 100)) return null;
  const all = n * n;
  const steps = all >= 1e9 ? `${Math.round(all / 1e9)} billion` : all >= 1e6 ? `${Math.round(all / 1e6)} million` : all.toLocaleString('en-US');
  return {
    text: `The input can have ${n.toLocaleString('en-US')} items. Is comparing every item with every other item fast enough?`,
    options: ['Yes, fast enough', 'No, too slow'], answer: slow ? 'No, too slow' : 'Yes, fast enough',
    right: slow ? `Exactly. That is about ${steps} steps. Your users would leave, and so would I.` : `Right. About ${steps} steps is nothing for a computer.`,
    wrong: slow ? `That is about ${steps} steps. Bring a book. We need a faster idea.` : `It is fine here. About ${steps} steps is nothing for a computer.`,
  };
}
const PLAN = 'Now tell me your idea in one or two sentences, before you code. Talk or type, both are fine. How would you solve it?';

// What Laura says when the AI cannot be reached. She never pretends to have judged an answer.
function offline(event, details) {
  if (event === 'crashed') return `It crashed. ${details ? `The last line says: \`${details.trim().split('\n').pop().slice(0, 140)}\`. ` : ''}Which line of yours does that point to?`;
  if (event === 'tested') return `${details.replace('The player submitted. ', '')} Do that one by hand, line by line. Where does your code do something you did not expect?`;
  if (event === 'passed') return 'Every test passed. I am almost proud. Before you submit: what would happen with an input one million times bigger?';
  if (event === 'ran') return 'It runs! That does not mean it is right. Which input could still break it?';
  if (event === 'idle') return 'You are quiet. Thinking or napping? Tell me the very next small step, even if it feels too easy.';
  return 'I can\'t judge that right now, my connection is slow. Try the idea in code and press Test. The tests are stricter than me anyway.';
}

function useLaura({ problem, user, active, codeRef, attemptNumber }) {
  const [msgs, setMsgs]   = useState([]);
  const [busy, setBusy]   = useState(false);
  const [done, setDone]   = useState({}); // finished steps
  const [voice, setVoice] = useState(() => readPref('evo-laura-voice', 'on') !== 'off');
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const all = useRef([]);       // the same messages, readable at once
  const queue = useRef([]);     // prepared questions that are still to come
  const turn = useRef(0);       // a newer event makes an older answer out of date
  const lastSign = useRef(Date.now());
  const quietAsks = useRef(0);
  const ranOnce = useRef(false);
  const mic = useRef(null);
  const live = useRef(false);
  const voiceOn = useRef(voice);
  voiceOn.current = voice;
  live.current = active;

  const quiet = useCallback(() => { window.speechSynthesis?.cancel(); setSpeaking(false); }, []);
  const speak = useCallback((text) => {
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance || !voiceOn.current || !live.current) return;
    const u = new window.SpeechSynthesisUtterance(text.replace(/`/g, ''));
    const english = synth.getVoices().filter(v => /^en/i.test(v.lang));
    const her = english.find(v => /female|samantha|aria|jenny|zira|sonia|karen|google us english/i.test(v.name)) || english[0];
    if (her) u.voice = her;
    u.lang = her?.lang || 'en-US'; u.rate = 1.02;
    u.onstart = () => setSpeaking(true); u.onend = () => setSpeaking(false); u.onerror = () => setSpeaking(false);
    synth.speak(u);
  }, []);
  const add = useCallback((m) => {
    all.current = [...all.current, { id: `${Date.now()}-${all.current.length}`, ...m }];
    setMsgs(all.current);
    lastSign.current = Date.now();
    if (m.role === 'laura') speak(m.say || m.text);
  }, [speak]);
  const mark = useCallback((step) => setDone(d => (d[step] ? d : { ...d, [step]: true })), []);

  const next = useCallback(() => {
    const q = queue.current.shift();
    if (q) add({ role: 'laura', ...q });
  }, [add]);

  // Ask the backend for Laura's next line. event says what just happened.
  const ask = useCallback(async (event, details = '') => {
    const mine = turn.current + 1;
    turn.current = mine;
    setBusy(true);
    let reply;
    try {
      const token = await user?.getIdToken?.();
      const res = await axios.post(`${API_BASE}/problems/${encodeURIComponent(problem.id)}/talk`, {
        event, details, attemptNumber,
        code: codeRef.current?.code || '', language: codeRef.current?.language || '',
        history: all.current.slice(-12).map(m => ({ role: m.role, text: m.code ? `${m.text} ${m.code}` : m.text })),
      }, { headers: { Authorization: `Bearer ${token}` }, timeout: 25000 });
      reply = res.data?.say ? { text: res.data.say, options: res.data.options } : null;
    } catch (err) {
      reply = err?.response?.status === 429 ? { text: err.response.data?.error || offline(event, details) } : null;
    }
    if (turn.current !== mine) return;
    setBusy(false);
    add({ role: 'laura', ...(reply || { text: offline(event, details) }) });
  }, [add, attemptNumber, codeRef, problem?.id, user]);

  // The question is on the screen: Laura starts
  const started = useRef(false);
  useEffect(() => {
    if (!active || started.current || !problem) return;
    started.current = true;
    const name = String(user?.displayName || '').split(' ')[0];
    queue.current = [caseQuestion(problem), speedQuestion(problem), { text: PLAN, step: 'plan' }].filter(Boolean);
    add({ role: 'laura', text: `Hi${name ? ` ${name}` : ''}, I'm Laura. ${HELLO[mix(problem.id + new Date().getDate()) % HELLO.length]}` });
    next();
  }, [active, problem, user, add, next]);
  useEffect(() => { if (!active) { quiet(); mic.current?.stop(); } }, [active, quiet]);
  useEffect(() => () => { window.speechSynthesis?.cancel(); mic.current?.abort?.(); }, []);

  const last = msgs[msgs.length - 1];
  const send = useCallback((text) => {
    const said = String(text || '').trim().slice(0, 700);
    if (!said) return;
    quiet();
    quietAsks.current = 0;
    const open = [...all.current].reverse().find(m => m.role === 'laura');
    add({ role: 'player', text: said });
    // A prepared question has a known answer, so she reacts at once
    if (open?.answer && open.options.some(o => o.toLowerCase() === said.toLowerCase())) {
      const right = open.answer.toLowerCase() === said.toLowerCase();
      add({ role: 'laura', good: right, text: right ? open.right : open.wrong });
      if (open.step) mark(open.step);
      next();
      return;
    }
    if (open?.step === 'plan') mark('plan');
    ask('message');
  }, [add, ask, mark, next, quiet]);

  // What happens in the editor: a run, a crash, tests
  const onEvent = useCallback((type, details) => {
    lastSign.current = Date.now();
    quietAsks.current = 0;
    if (type === 'ran') { mark('code'); if (ranOnce.current) return; ranOnce.current = true; }
    if (type === 'passed') { mark('code'); mark('test'); }
    queue.current = []; // the player is past the warm up questions
    quiet();
    ask(type, details);
  }, [ask, mark, quiet]);

  // Quiet for a while: she looks at the code and helps with the next small step, at most twice in a row
  useEffect(() => {
    if (!active) return undefined;
    let seen = codeRef.current?.code;
    const id = setInterval(() => {
      if (codeRef.current?.code !== seen) { seen = codeRef.current?.code; lastSign.current = Date.now(); quietAsks.current = 0; }
      if (document.hidden || busy || listening || speaking || quietAsks.current >= 2) return;
      if (Date.now() - lastSign.current > 80000) { quietAsks.current += 1; lastSign.current = Date.now(); ask('idle'); }
    }, 2000);
    return () => clearInterval(id);
  }, [active, busy, listening, speaking, ask, codeRef]);

  const canListen = typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  const [micNote, setMicNote] = useState('');
  const listen = useCallback(() => {
    if (mic.current) { mic.current.stop(); return; }
    quiet(); setMicNote('');
    const r = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
    let text = '';
    r.lang = 'en-US'; r.interimResults = true; r.continuous = false;
    r.onresult = (e) => { text = Array.from(e.results).map(x => x[0].transcript).join(''); setHeard(text); };
    r.onerror = (e) => { if (e.error === 'not-allowed') setMicNote('Allow the microphone in your browser, or type your answer.'); else if (e.error === 'no-speech') setMicNote('I heard nothing. Try again a little louder.'); };
    r.onend = () => { mic.current = null; setListening(false); setHeard(''); if (live.current && text.trim()) send(text); };
    mic.current = r;
    try { r.start(); setListening(true); } catch (e) { mic.current = null; }
  }, [quiet, send]);
  const toggleVoice = () => { const on = !voice; savePref('evo-laura-voice', on ? 'on' : 'off'); setVoice(on); if (!on) quiet(); };

  return { msgs, last, busy, done, voice, toggleVoice, speaking, listening, heard, canListen, listen, micNote, send, onEvent };
}

// Text with `code` parts
const Rich = ({ text }) => String(text).split('`').map((part, i) => (i % 2
  ? <code key={i} style={{ background: '#0b0f1a', borderRadius: 5, padding: '1px 5px', color: '#c3e88d', fontFamily: 'var(--font-mono)', fontSize: '0.93em', overflowWrap: 'anywhere' }}>{part}</code>
  : <React.Fragment key={i}>{part}</React.Fragment>));

function LauraFace({ size, speaking }) {
  return (
    <span style={{ position: 'relative', display: 'inline-flex', flexShrink: 0, borderRadius: '50%' }}>
      {speaking && !calmMotion() && <motion.span aria-hidden="true" animate={{ scale: [1, 1.22], opacity: [0.7, 0] }} transition={{ duration: 1.1, repeat: Infinity }} style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: '#b18cff' }} />}
      <span style={{ position: 'relative', display: 'inline-flex', borderRadius: '50%', boxShadow: speaking ? '0 0 0 3px #b18cff' : '0 0 0 2px #b18cff66' }}><Person name={LAURA} color="#b18cff" size={size} /></span>
    </span>
  );
}

// Everyday places where each idea is at work. The first one that fits the mission's tags is shown.
const REAL_LIFE = [
  ['Trie', 'the word suggestions on your phone keyboard'],
  ['Union Find', 'finding which computers or friends belong to one connected group'],
  ['Shortest Path', 'the route your maps app picks'],
  ['Topological Sort', 'installing apps in the right order when one needs another'],
  ['Sliding Window', 'spotting too many login attempts in the last minute'],
  ['Backtracking', 'solving a sudoku or planning a timetable without clashes'],
  ['Binary Search', 'finding the exact update that broke an app, out of thousands'],
  ['Heap', 'hospital queues, where the most urgent patient goes first'],
  ['BFS', 'suggesting friends of friends, or finding the nearest exit'],
  ['Stack', 'the undo button and the back button in your browser'],
  ['Linked List', 'the next and previous song in a playlist'],
  ['Queue', 'printing documents in the order people sent them'],
  ['Prefix Sum', 'showing the total steps between any two days in a fitness app'],
  ['Bit Manipulation', 'storing many on and off settings in one tiny number'],
  ['Two Pointers', 'comparing two sorted lists, such as your bank records and a shop\'s records'],
  ['Dynamic Programming', 'spell check, which finds the closest word to your typo'],
  ['Hash Table', 'finding your account in a moment among millions when you log in'],
  ['DFS', 'searching every folder inside a folder on your computer'],
  ['Graph', 'maps, social networks and flight connections'],
  ['Tree', 'the folders on your computer and the parts of every web page'],
  ['Greedy', 'fitting the most meetings into one room in a day'],
  ['Sorting', 'sorting a shop page by price or rating'],
  ['Matrix', 'editing photos, because every picture is a grid of numbers'],
  ['String', 'searching for a word inside your messages'],
  ['Math', 'the calculations behind payments, games and maps'],
  ['Array', 'any app that shows a list, such as orders, songs or messages'],
];
const realLife = (problem) => REAL_LIFE.find(([tag]) => problem.tags?.includes(tag))?.[1];

// Why this question is worth the player's time
function WhyCard({ problem }) {
  const everyday = realLife(problem);
  const rows = [['🎓', 'You will learn', problem.pattern], ['🌍', 'In real life', everyday && `This idea is behind ${everyday}.`], ['💡', 'Why it matters', problem.whyItMatters]].filter(r => r[2]);
  if (!rows.length) return null;
  return (
    <div style={{ background: '#1a1a33', border: '1px solid #b18cff44', borderRadius: 12, padding: '10px 12px', display: 'grid', gap: 8 }}>
      {rows.map(([icon, label, text]) => (
        <div key={label} style={{ display: 'flex', gap: 8, fontSize: 14, lineHeight: 1.45 }}>
          <span aria-hidden="true">{icon}</span>
          <span style={{ color: '#e4e9f5' }}><strong style={{ color: '#c9b3ff' }}>{label}:</strong> {text}</span>
        </div>
      ))}
    </div>
  );
}

function LauraChat({ laura, problem, phone }) {
  const [draft, setDraft] = useState('');
  const box = useRef(null);
  const { msgs, last, busy, done, listening, heard } = laura;
  useEffect(() => { const el = box.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: calmMotion() ? 'auto' : 'smooth' }); }, [msgs.length, busy, heard]);
  const submit = (e) => { e?.preventDefault(); laura.send(draft); setDraft(''); };
  const btn = { minWidth: 44, minHeight: 44, borderRadius: 10, border: 0, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 800, fontSize: 14, padding: '0 12px' };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <ol aria-label="Your steps" style={{ listStyle: 'none', margin: 0, padding: '10px 14px', display: 'flex', gap: 6, borderBottom: '1px solid #273148' }}>
        {STEPS.map(([id, label], i) => {
          const now = !done[id] && STEPS.slice(0, i).every(s => done[s[0]]);
          return (
            <li key={id} style={{ flex: 1, textAlign: 'center', fontSize: 11.5, fontWeight: 700, color: done[id] ? '#3ddc97' : now ? '#fff' : '#a3acc2' }}>
              <motion.div animate={{ background: done[id] ? '#3ddc97' : now ? '#b18cff' : '#273148' }} style={{ height: 5, borderRadius: 5, marginBottom: 4 }} />
              {done[id] ? '✓ ' : ''}{label}
            </li>
          );
        })}
      </ol>

      <div ref={box} role="log" aria-label="Conversation with Laura" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <WhyCard problem={problem} />
        {msgs.map(m => (
          <motion.div key={m.id} initial={calmMotion() ? false : { opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            style={{ alignSelf: m.role === 'laura' ? 'flex-start' : 'flex-end', maxWidth: '92%', background: m.role === 'laura' ? '#1f2740' : '#35c4e6', color: m.role === 'laura' ? '#eef1f8' : '#06212a', border: `1px solid ${m.good === true ? '#3ddc97' : m.good === false ? '#f2c14e' : 'transparent'}`, borderRadius: m.role === 'laura' ? '4px 14px 14px 14px' : '14px 4px 14px 14px', padding: '9px 12px', fontSize: 14.5, lineHeight: 1.5, fontWeight: m.role === 'laura' ? 400 : 600, overflowWrap: 'anywhere' }}>
            {m.role === 'laura' ? <Rich text={m.text} /> : m.text}
            {m.code && <pre style={{ margin: '8px 0 0', background: '#0b0f1a', borderRadius: 8, padding: '8px 10px', color: '#c3e88d', fontSize: 13, fontFamily: 'var(--font-mono)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.code}</pre>}
          </motion.div>
        ))}
        {busy && <div role="status" style={{ alignSelf: 'flex-start', color: '#c9b3ff', fontSize: 13.5 }}>Laura is thinking...</div>}
        {listening && <div role="status" style={{ alignSelf: 'flex-end', maxWidth: '92%', border: '1px dashed #35c4e6', borderRadius: 14, padding: '9px 12px', color: '#9fe3f0', fontSize: 14.5 }}>{heard || 'Listening...'}</div>}
        {!busy && !listening && last?.role === 'laura' && last.options?.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {last.options.map(o => (
              <button key={o} type="button" onClick={() => laura.send(o)}
                style={{ ...btn, background: '#b18cff22', border: '1px solid #b18cff', color: '#e4d9ff', fontFamily: last.code ? 'var(--font-mono)' : 'inherit', textAlign: 'left', overflowWrap: 'anywhere' }}>{o}</button>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={submit} style={{ borderTop: '1px solid #273148', padding: phone ? '10px 12px calc(10px + env(safe-area-inset-bottom, 0px))' : '10px 12px' }}>
        {laura.micNote && <div role="status" style={{ color: '#f2c14e', fontSize: 13, marginBottom: 8 }}>{laura.micNote}</div>}
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          {laura.canListen && (
            <button type="button" onClick={laura.listen} aria-pressed={listening} aria-label={listening ? 'Stop and send' : 'Answer with your voice'} title={listening ? 'Stop and send' : 'Answer with your voice'}
              style={{ ...btn, background: listening ? '#e11d48' : '#b18cff', color: listening ? '#fff' : '#160b2e', fontSize: 18, padding: 0 }}>{listening ? '■' : '🎤'}</button>
          )}
          <textarea value={draft} onChange={e => setDraft(e.target.value)} aria-label="Your answer to Laura" placeholder={laura.canListen ? 'Talk or type...' : 'Type your answer...'} rows={Math.min(4, 1 + Math.floor(draft.length / 34))}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e); }}
            style={{ flex: 1, minWidth: 0, minHeight: 44, boxSizing: 'border-box', resize: 'none', background: '#0b0f1a', border: '1px solid #33405e', borderRadius: 10, color: '#eef1f8', fontSize: phone ? 16 : 14, lineHeight: 1.4, fontFamily: 'inherit', padding: '11px 12px' }} />
          <button type="submit" disabled={!draft.trim()} style={{ ...btn, background: draft.trim() ? '#35c4e6' : '#273148', color: draft.trim() ? '#06212a' : '#a3acc2', cursor: draft.trim() ? 'pointer' : 'default' }}>Send</button>
        </div>
      </form>
    </div>
  );
}

// Phone, or panel closed: her latest words stay on screen, one tap opens the conversation
function LauraStrip({ laura, onOpen }) {
  const said = [...laura.msgs].reverse().find(m => m.role === 'laura');
  return (
    <button type="button" onClick={onOpen}
      style={{ width: '100%', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', background: '#1a1a33', border: 0, borderBottom: '1px solid #b18cff55', color: '#eef1f8', padding: '8px 12px', cursor: 'pointer', fontFamily: 'inherit' }}>
      <LauraFace size={40} speaking={laura.speaking} />
      <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{laura.busy ? 'Laura is thinking...' : (said?.text || '').replace(/`/g, '')}</span>
      <span style={{ flexShrink: 0, background: '#b18cff', color: '#160b2e', borderRadius: 20, padding: '7px 14px', fontSize: 13, fontWeight: 800 }}>Answer</span>
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// THE STAGE: a 3D scene that acts out every run and test (MissionScene.js).
// Small above the question while coding, the whole screen when the player submits.
// ─────────────────────────────────────────────────────────────────────────────
const STAGE_CSS = `
.ms{position:relative;width:100%;height:100%;overflow:hidden;background:#141a33;border-bottom:1px solid #273148;box-sizing:border-box}
.ms.full{position:fixed;inset:0;z-index:45;height:auto;border:0;animation:msIn .35s ease-out}
.ms-host,.ms-over{position:absolute;inset:0}
.ms-over{pointer-events:none;overflow:hidden;font-family:var(--font-ui)}
.ms-canvas{display:block;width:100%;height:100%;touch-action:pan-y}
.ms-say{position:absolute;left:0;top:0;width:max-content;max-width:min(210px,56%);padding:7px 11px;border-radius:13px;background:#fff;color:#121826;font-size:13px;font-weight:700;line-height:1.3;opacity:0;box-shadow:0 5px 16px rgba(0,0,0,.35)}
.ms-say.on{opacity:1;animation:msPop .28s cubic-bezier(.2,1.6,.4,1)}
.ms-say.machine{background:#10142a;color:#8fe3ff;border:1px solid #8fe3ff66}
.ms-say.duck{background:#ffe27a}
.ms-hud{position:absolute;left:12px;top:10px;color:#fff;font-size:13px;font-weight:800;text-shadow:0 1px 6px #000a}
.ms-hud.hot{color:#ffd36a}
.ms-cap{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);max-width:calc(100% - 124px);box-sizing:border-box;padding:6px 14px;border-radius:12px;font-size:13px;font-weight:700;line-height:1.35;text-align:center;overflow-wrap:anywhere;opacity:0;transition:opacity .2s}
.ms-cap.on{opacity:1}.ms-cap.ok{background:#0f5a3d;color:#d3ffea}.ms-cap.bad{background:#7a2236;color:#ffe3e8}
.ms-over.big .ms-say{font-size:19px;max-width:min(340px,70%);padding:12px 17px;border-radius:18px}
.ms-over.big .ms-hud{left:24px;top:22px;font-size:24px}.ms-over.big .ms-cap{bottom:34px;font-size:19px;padding:11px 22px}
.ms-btns{position:absolute;right:8px;bottom:8px;display:flex;gap:6px}.ms.full .ms-cap{max-width:92%;width:max-content}.ms.full .ms-btns{bottom:auto;top:18px;right:20px}
.ms-btns button{min-width:44px;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid #ffffff2e;background:#0b0f1acc;color:#eef1f8;font:700 14px var(--font-ui);cursor:pointer}
.ms-over:not(.big) .ms-say{font-size:12px;padding:5px 9px;border-radius:11px;max-width:170px}.ms-over:not(.big) .ms-cap{font-size:12px;padding:4px 10px;bottom:6px;width:max-content;max-width:calc(100% - 100px)}.ms:not(.full) .ms-btns{right:2px;bottom:2px}.ms:not(.full) .ms-btns button{padding:0;border:0;background:none;filter:drop-shadow(0 1px 3px #000a)}.ms-btns button:focus-visible{outline:2px solid #35c4e6;outline-offset:2px}
@keyframes msIn{from{opacity:0}}@keyframes msPop{from{scale:.5;opacity:0}}
@media (prefers-reduced-motion:reduce){.ms.full,.ms-say.on{animation:none}}
`;
const getStageColor = (problem) => ['#35c4e6', '#a78bfa', '#ff8fb1', '#ff9f5a', '#5ad19a', '#6aa8ff'][mix(problem?.id || '') % 6];
// What kind of result this is, so the stage can show the right kind of trouble
function orderKind(r) {
  if (r.passed) return 'pass';
  if (r.error) return 'offline';
  if (/time limit/i.test(r.statusDesc || '')) return 'slow';
  if (r.stderr || /error/i.test(r.statusDesc || '')) return 'crash';
  const got = String(r.output ?? '').trim(), want = String(r.expected ?? '').trim();
  if (!got || got === 'null') return 'empty';
  return /^-?\d+$/.test(got) && /^-?\d+$/.test(want) && Math.abs(Number(got) - Number(want)) === 1 ? 'close' : 'wrong';
}

function MissionStage({ scene, user, userData, accent, speaking, full, onSkip }) {
  const host = useRef(null);
  const [works, setWorks] = useState(true);
  const [sound, setSound] = useState(() => readPref('evo-stage-sound', 'on') !== 'off');
  const first = useRef({ uid: user?.uid, userData, accent, sound });
  useEffect(() => {
    let dead = false;
    import('./MissionScene').then((m) => {
      if (dead || !host.current) return;
      scene.current = m.default(host.current, first.current);
      if (!scene.current) setWorks(false);
    }).catch(() => { if (!dead) setWorks(false); }); // no 3D on this device: the mission works as before
    return () => { dead = true; scene.current?.destroy(); scene.current = null; };
  }, [scene]);
  useEffect(() => { scene.current?.talk(speaking); }, [scene, speaking]);
  useEffect(() => { scene.current?.big(full); }, [scene, full]);
  useEffect(() => {
    if (!full) return undefined;
    const key = (e) => { if (e.key === 'Escape') onSkip(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [full, onSkip]);
  const flip = () => { const on = !sound; savePref('evo-stage-sound', on ? 'on' : 'off'); setSound(on); scene.current?.sound(on); };
  if (!works) return null;
  return (
    <div className={`ms${full ? ' full' : ''}`}>
      <style>{STAGE_CSS}</style>
      <div ref={host} className="ms-host" role="img" aria-label="A cartoon machine powered by your code. It acts out the test results, which are also listed below the editor." />
      <div className="ms-btns">
        <button type="button" onClick={flip} aria-label={sound ? 'Turn the machine sounds off' : 'Turn the machine sounds on'} title={sound ? 'Sounds on' : 'Sounds off'}>{sound ? '🔔' : '🔕'}</button>
        {full && <button type="button" onClick={onSkip} autoFocus>Skip</button>}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// CINEMATIC SCENE (intro)
// ─────────────────────────────────────────────────────────────────────────────
function CinematicScene({ problem, onReveal, attemptNumber, attemptConfig, onBack }) {
  const companyColor = {
    Google: '#4285f4', Amazon: '#ff9900', Apple: '#a2aaad', Meta: '#0081fb',
    Microsoft: '#00a4ef', Oracle: '#f80000', Salesforce: '#00a1e0',
    Adobe: '#ff0000', Broadcom: '#cc092f',
  }[problem.companies?.[0]] || '#35c4e6';

  return (
    <div style={{ minHeight: '100vh', background: '#0b0f1a', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '84px 24px 24px', fontFamily: 'var(--font-ui)', position: 'relative', overflow: 'hidden' }}>
      {/* Background orb */}
      <motion.div animate={{ scale: [1, 1.2, 1], opacity: [0.05, 0.1, 0.05] }}
        transition={{ duration: 6, repeat: Infinity }}
        style={{ position: 'absolute', top: '50%', left: '50%', width: 600, height: 600, background: `radial-gradient(circle, ${companyColor}22, transparent)`, borderRadius: '50%', transform: 'translate(-50%, -50%)', zIndex: 0 }} />

      {/* Back button */}
      {onBack && (
        <BackButton onClick={onBack} style={{ position: 'absolute', top: 20, left: 20, zIndex: 2 }} />
      )}

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8 }}
        style={{ maxWidth: 700, width: '100%', position: 'relative', zIndex: 1 }}>

        {/* Attempt + company badges */}
        <motion.div initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }}
          style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
          <div style={{ background: companyColor + '22', border: `1px solid ${companyColor}44`, borderRadius: 20, padding: '4px 14px', color: companyColor, fontSize: 12, fontWeight: 700 }}>
            {problem.companies?.join(' · ') || 'FAANG'}
          </div>
          <div style={{ background: '#ffffff11', border: '1px solid #ffffff22', borderRadius: 20, padding: '4px 14px', color: '#ccc', fontSize: 12 }}>
            {problem.difficulty}
          </div>
          {problem.isBoss && (
            <div style={{ background: '#ff6b6b33', border: '1px solid #ff6b6b66', borderRadius: 20, padding: '4px 14px', color: '#ff6b6b', fontSize: 12, fontWeight: 900 }}>
              BOSS
            </div>
          )}
          {problem.enterpriseOnly && (
            <div style={{ background: '#a78bfa22', border: '1px solid #a78bfa44', borderRadius: 20, padding: '4px 14px', color: '#a78bfa', fontSize: 12, fontWeight: 700 }}>
              Enterprise
            </div>
          )}
          <AttemptBadge attemptNumber={attemptNumber} config={attemptConfig} />
        </motion.div>

        {/* Title */}
        <motion.h1 initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 }}
          style={{ fontSize: 28, fontWeight: 900, margin: '0 0 24px', color: 'var(--app-ink)' }}>
          {problem.title}
        </motion.h1>

        {/* XP decay preview */}
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }}>
          <XPDecayBar attemptNumber={attemptNumber} baseXP={problem.xpReward || 100} baseCredits={problem.creditReward || 20} />
        </motion.div>

        {/* Cinematic story */}
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.6 }}
          style={{ background: '#121828', border: `1px solid ${companyColor}33`, borderRadius: 16, padding: '20px 24px', marginBottom: 20, position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, transparent, ${companyColor}, transparent)` }} />
          <div style={{ color: companyColor, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Mission Briefing</div>
          <p style={{ color: 'var(--app-ink)', fontSize: 16, lineHeight: 1.7, margin: 0, maxWidth: '65ch' }}>
            {problem.cinematicStory || problem.description || ''}
          </p>
        </motion.div>

        {/* What it is good for. The memory hook gives the idea away, so it comes after the solve. */}
        <div style={{ marginBottom: 14 }}><WhyCard problem={problem} /></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
          <LauraFace size={52} />
          <span style={{ color: '#c9d1e2', fontSize: 14.5, lineHeight: 1.5 }}><strong style={{ color: '#fff' }}>Laura</strong> will be with you the whole time. She asks questions about your answer and your code. Talk to her or type.</span>
        </div>

        {/* Reveal button */}
        <motion.button key="reveal" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              onClick={onReveal}
              style={{ width: '100%', background: 'var(--app-accent)', border: 0, borderRadius: 12, color: 'var(--app-accent-ink)', cursor: 'pointer', fontSize: 16, fontWeight: 700, padding: '14px 0', boxShadow: `0 0 20px ${companyColor}33` }}>
              {attemptNumber > 1 ? `Attempt #${attemptNumber}: Start with Laura` : 'Start with Laura'}
            </motion.button>
      </motion.div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// RESULT SCREEN
// ─────────────────────────────────────────────────────────────────────────────
function ResultScreen({ problem, result, onContinue, onRetry, onRetrySave, saving, attemptNumber, allAttempts }) {
  const passed     = result.allPassed;
  const xpEarned   = result.xp;
  const crEarned   = result.credits;
  const stars      = passed ? (attemptNumber === 1 ? 3 : attemptNumber === 2 ? 2 : 1) : 0;
  const nextCfg    = getAttemptConfig(attemptNumber + 1);
  useEffect(() => { if (passed) celebrate(); }, [passed]);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      style={{ position: 'fixed', inset: 0, background: '#0b0f1acc', backdropFilter: 'blur(12px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 24, fontFamily: 'var(--font-ui)' }}>

      <motion.div initial={{ scale: 0.85, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', damping: 22 }}
        style={{ background: '#121828', border: passed ? '1px solid #3ddc9744' : '1px solid #ff6b6b33', borderRadius: 20, padding: 28, maxWidth: 480, width: '100%', maxHeight: '90vh', overflowY: 'auto' }}>

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 1, repeat: passed ? 3 : 0 }}
            style={{ fontSize: 48, marginBottom: 8 }}>{passed ? '🎉' : '💪'}</motion.div>
          <h2 style={{ color: passed ? '#3ddc97' : '#ff6b6b', fontSize: 20, fontWeight: 900, margin: '0 0 6px' }}>
            {passed ? 'All Tests Passed!' : result.total > 1 && result.passed === result.total - 1 ? 'So Close! One Test Left.' : 'Not Quite. Keep Going!'}
          </h2>
          <div style={{ color: '#a3acc2', fontSize: 13 }}>{passed ? `Solved on attempt #${attemptNumber}` : 'Your code is still there. Laura is waiting for you.'}</div>
        </div>

        {/* Stars */}
        {passed && (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
            <StarRating stars={stars} />
          </div>
        )}

        {/* Test results */}
        <div style={{ background: '#ffffff08', border: '1px solid #ffffff11', borderRadius: 10, padding: '10px 14px', marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#ccc', fontSize: 14, fontWeight: 700 }}>
            <span>Test Cases</span>
            <span style={{ color: passed ? '#3ddc97' : '#ff6b6b' }}>{result.passed}/{result.total} passed</span>
          </div>
        </div>

        {/* Save failed warning */}
        {result.saveFailed && (
          <div style={{ background: '#ff6b6b11', border: '1px solid #ff6b6b33', borderRadius: 10, padding: '10px 14px', marginBottom: 14 }}>
            <div style={{ color: '#ef9090', fontSize: 12, lineHeight: 1.6, marginBottom: onRetrySave ? 8 : 0 }}>
              Your result could not be saved to the server, so XP and progress were not updated yet.
            </div>
            {onRetrySave && (
              <button
                onClick={onRetrySave}
                disabled={saving}
                style={{ background: '#ff6b6b22', border: '1px solid #ff6b6b66', borderRadius: 8, color: '#ef9090', cursor: saving ? 'not-allowed' : 'pointer', fontSize: 12, fontWeight: 700, opacity: saving ? 0.6 : 1, padding: '6px 14px' }}
              >
                {saving ? 'Saving...' : 'Retry saving'}
              </button>
            )}
          </div>
        )}

        {/* XP & Credits earned */}
        {passed && !result.saveFailed && (xpEarned > 0 || crEarned > 0) && (
          <motion.div animate={{ y: [0, -6, 0] }} transition={{ duration: 1.5, repeat: 3 }}
            style={{ display: 'flex', gap: 10, justifyContent: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
            {[
              { val: xpEarned, unit: 'XP', color: '#a78bfa', glow: '#a78bfa44' },
              { val: crEarned, unit: 'credits', color: '#f2c14e', glow: '#f2c14e44' },
            ].map(({ val, unit, color, glow }) => (
              <div key={unit} style={{ background: glow, border: `1px solid ${color}66`, borderRadius: 30, padding: '8px 22px', color, fontSize: 18, fontWeight: 900, boxShadow: `0 0 16px ${glow}` }}>
                +<CountUp value={val} /> {unit}
              </div>
            ))}
          </motion.div>
        )}

        {/* Repeat solve note */}
        {passed && result.alreadySolved && !result.saveFailed && (
          <div style={{ background: '#35c4e611', border: '1px solid #35c4e633', borderRadius: 10, padding: '10px 14px', marginBottom: 14, color: '#9fe3f0', fontSize: 12, lineHeight: 1.6 }}>
            You already solved this mission earlier, so no extra XP this time.
          </div>
        )}

        {/* Attempt history */}
        {allAttempts?.length > 0 && (
          <div style={{ background: '#ffffff06', border: '1px solid #ffffff0a', borderRadius: 10, padding: '10px 14px', marginBottom: 14 }}>
            <div style={{ color: '#a3acc2', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', marginBottom: 8 }}>Attempt History</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {allAttempts.map((a, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: '#a3acc2' }}>#{a.attemptNumber}: {getAttemptConfig(a.attemptNumber).label}</span>
                  <span style={{ color: a.passed ? '#3ddc97' : '#ff6b6b' }}>{a.passed ? `✓ +${a.xpAwarded}XP` : '✗ 0XP'}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Score decay warning for next attempt */}
        {!passed && attemptNumber < 5 && (
          <div style={{ background: '#f2c14e11', border: '1px solid #f2c14e33', borderRadius: 10, padding: '10px 14px', marginBottom: 14 }}>
            <div style={{ color: '#f2c14e', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Next Attempt: {nextCfg.badge}</div>
            <div style={{ color: '#a3acc2', fontSize: 12 }}>
              {nextCfg.hintsUnlocked > 0 && `${nextCfg.hintsUnlocked} hint${nextCfg.hintsUnlocked > 1 ? 's' : ''} will unlock. `}
              {nextCfg.solutionUnlocked && 'Solution will be revealed. '}
              XP reduces to {Math.round(nextCfg.xpMult * 100)}%.
            </div>
          </div>
        )}

        {/* Pattern learned */}
        {passed && (
          <div style={{ background: '#a78bfa11', border: '1px solid #a78bfa33', borderRadius: 10, padding: '10px 14px', marginBottom: 14 }}>
            <div style={{ color: '#a78bfa', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>Pattern Learned</div>
            <div style={{ color: '#c8a8f7', fontSize: 13 }}>{problem.pattern}</div>
            <div style={{ color: '#c9d1e2', fontSize: 13, lineHeight: 1.5, marginTop: 4 }}>{problem.memoryHook}</div>
            {realLife(problem) && <div style={{ color: '#c9d1e2', fontSize: 13, lineHeight: 1.5, marginTop: 8 }}>🌍 <strong>You now know the idea behind</strong> {realLife(problem)}.</div>}
          </div>
        )}

        {/* Company HR visibility note */}
        {passed && <div style={{ background: '#ffffff06', border: '1px solid #ffffff0a', borderRadius: 10, padding: '10px 14px', marginBottom: 16 }}>
          <div style={{ color: '#a3acc2', fontSize: 11 }}>
            📊 <strong style={{ color: '#a3acc2' }}>Company Profile Visible:</strong>{' '}
            {attemptNumber === 1 ? '⭐⭐⭐ First-try solve: strong signal for FAANG/Enterprise roles' :
             attemptNumber === 2 ? '⭐⭐ Solved with hints: good candidate, used guidance' :
             attemptNumber === 3 ? '⭐ Solved after struggle: shows persistence' :
             attemptNumber >= 4  ? 'Solved after viewing solution: learning mode' :
             'Profile updated'}
          </div>
        </div>}

        {/* Buttons */}
        <div style={{ display: 'flex', gap: 10 }}>
          {!passed && (
            <button onClick={onRetry}
              style={{ flex: 1, background: '#273148', border: '1px solid #2a3a4a', borderRadius: 10, color: '#ccc', cursor: 'pointer', fontSize: 14, fontWeight: 600, padding: '12px 0' }}>
              Try Again (A#{attemptNumber + 1})
            </button>
          )}
          <button onClick={onContinue}
            style={{ flex: 1, background: passed ? 'linear-gradient(135deg, #3ddc97, #35c4e6)' : '#273148', border: 'none', borderRadius: 10, color: '#fff', cursor: 'pointer', fontSize: 14, fontWeight: 700, padding: '12px 0', boxShadow: passed ? '0 0 20px #3ddc9733' : 'none' }}>
            {passed ? 'Continue →' : 'Back to Map'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SIDE PANEL: Laura, hints and solution (next to the editor)
// ─────────────────────────────────────────────────────────────────────────────
const PANEL = 'clamp(300px, 27vw, 400px)';
function SideAssistPanel({ problem, attemptNumber, attemptConfig, laura, onClose }) {
  const phone = useIsPhone();
  const [tab, setTab] = useState('laura');
  const tabs = ['laura', 'hints', ...(attemptConfig.solutionUnlocked ? ['solution'] : [])];

  return (
    <motion.div initial={{ x: 320, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 320, opacity: 0 }}
      transition={{ type: 'spring', damping: 24, stiffness: 260 }}
      style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: phone ? '100%' : PANEL, background: '#121828', borderLeft: '1px solid #273148', zIndex: 30, display: 'flex', flexDirection: 'column', fontFamily: 'var(--font-ui)' }}>

      {/* Header */}
      <div style={{ padding: '10px 14px', borderBottom: '1px solid #273148', display: 'flex', alignItems: 'center', gap: 10 }}>
        <LauraFace size={46} speaking={laura.speaking} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: '#fff', fontSize: 15, fontWeight: 800 }}>{LAURA}</div>
          <div style={{ color: '#c9b3ff', fontSize: 12.5 }}>{laura.listening ? 'Listening to you' : laura.busy ? 'Thinking' : laura.speaking ? 'Talking' : 'Fictional interviewer'}</div>
        </div>
        <button type="button" onClick={laura.toggleVoice} aria-label={laura.voice ? 'Turn her voice off' : 'Turn her voice on'} title={laura.voice ? 'Voice on' : 'Voice off'}
          style={{ background: 'none', border: '1px solid #33405e', borderRadius: 10, color: '#eef1f8', cursor: 'pointer', fontSize: 16, minWidth: 44, minHeight: 44 }}>{laura.voice ? '🔊' : '🔇'}</button>
        <button type="button" onClick={onClose} aria-label="Close the panel" style={{ background: 'none', border: 'none', color: '#a3acc2', cursor: 'pointer', fontSize: 18, minWidth: 36, minHeight: 44, flexShrink: 0 }}>✕</button>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid #273148' }}>
        {tabs.map(t => (
          <button key={t} onClick={() => setTab(t)}
            style={{ flex: 1, background: 'none', border: 'none', borderBottom: tab === t ? '2px solid #35c4e6' : '2px solid transparent', color: tab === t ? '#35c4e6' : '#a3acc2', cursor: 'pointer', fontSize: 13, fontWeight: 700, padding: phone ? '13px 4px' : '9px 4px' }}>
            {t === 'laura' ? 'Laura' : t === 'hints' ? 'Hints' : 'Solution'}
          </button>
        ))}
      </div>

      {tab === 'laura' && <LauraChat laura={laura} problem={problem} phone={phone} />}

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px', display: tab === 'laura' ? 'none' : 'flex', flexDirection: 'column', gap: 10 }}>
        {tab === 'hints' && (
          attemptConfig.hintsUnlocked === 0 ? (
            <div style={{ color: '#a3acc2', fontSize: 13, lineHeight: 1.6 }}>
              Hints unlock after your first unsuccessful attempt. Give it your best shot first.
            </div>
          ) : (
            <HintPanel
              hints={problem.hints || []}
              hintsUnlocked={attemptConfig.hintsUnlocked}
              problemId={problem.id}
              attemptNumber={attemptNumber}
            />
          )
        )}

        {tab === 'solution' && attemptConfig.solutionUnlocked && (
          <SolutionPanel
            solution={problem.solution || problem.solutionCode}
            pattern={problem.pattern}
            memoryHook={problem.memoryHook}
            timeComplexity={problem.timeComplexity}
            spaceComplexity={problem.spaceComplexity}
          />
        )}
      </div>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────────────────────────
export default function CinematicProblemSolver({ user, userData, setUserData }) {
  const { problemId } = useParams();
  const navigate      = useNavigate();

  const [problem,       setProblem]       = useState(null);
  const [loading,       setLoading]       = useState(true);
  const [error,         setError]         = useState('');
  const [phase,         setPhase]         = useState('cinematic'); // cinematic | editor | result
  const [result,        setResult]        = useState(null);
  const [attemptNumber, setAttemptNumber] = useState(1);
  const [allAttempts,   setAllAttempts]   = useState([]);
  const phone = useIsPhone();
  const [showSidePanel, setShowSidePanel] = useState(() => window.innerWidth >= 1000); // smaller screens need the space for the editor
  const [saving,        setSaving]        = useState(false);
  const lastFail = useRef(''); // the test that broke the last submit, so Laura can talk about it
  const lastSubmission = useRef(null); // last payload sent to the backend, kept so a failed save can be retried

  const attemptConfig = getAttemptConfig(attemptNumber);
  const codeRef = useRef(null); // the player's current code, so Laura can talk about it
  // ── The 3D stage ──
  const scene = useRef(null);
  const [showtime, setShowtime] = useState(false); // the stage fills the screen after a submit
  const skipShow = useCallback(() => { scene.current?.skip(); setShowtime(false); }, []);
  const onPlay = useCallback((type, data = {}) => {
    const s = scene.current;
    if (!s) return undefined;
    if (type === 'type') s.type();
    if (type === 'run') s.busy();
    if (type === 'ran' || type === 'crashed') s.ran(type === 'ran');
    if (type === 'stopped') s.idle();
    if (type === 'start') { s.start(data.total); if (data.submit) setShowtime(true); }
    if (type === 'test') s.test({ kind: orderKind(data.r), index: data.index, want: data.r.expected, got: data.r.output });
    if (type === 'end') {
      // Never hold the result back for long, for example when the tab is in the background
      const show = Promise.race([s.end(data), new Promise(r => setTimeout(r, 15000))]);
      return data.submit ? show.then(() => setShowtime(false)) : show;
    }
    return undefined;
  }, []);
  const laura = useLaura({ problem, user, active: phase === 'editor', codeRef, attemptNumber });

  // ── Load problem + previous attempt count ────────────────────────────────
  useEffect(() => {
    if (!problemId) {
      setError('Problem ID missing.');
      setLoading(false);
      return;
    }

    if (!user?.uid) {
      setError('Please login first.');
      setLoading(false);
      return;
    }

    let alive = true;

    const loadProblem = async () => {
      setLoading(true);
      setError('');

      try {
        const probRes = await axios.get(`${API_BASE}/problems/${problemId}`);

        if (!alive) return;

        if (probRes.data?.problem) {
          setProblem(probRes.data.problem);
        } else {
          setError('Problem not found.');
          setProblem(null);
        }

        try {
          const attDoc = await getDoc(
            doc(db, 'userProblemAttempts', `${user.uid}_${problemId}`)
          );

          if (!alive) return;

          if (attDoc.exists()) {
            const data = attDoc.data();
            setAttemptNumber((data.attemptCount || 0) + 1);
            setAllAttempts(data.attempts || []);
          } else {
            setAttemptNumber(1);
            setAllAttempts([]);
          }
        } catch (attemptErr) {
          console.warn('Attempt fetch failed:', attemptErr);
          setAttemptNumber(1);
          setAllAttempts([]);
        }
      } catch (err) {
        console.error('Problem fetch failed:', err);
        if (!alive) return;
        setProblem(null);
        setError(
          err?.response?.data?.error ||
          err?.message ||
          'Failed to load problem.'
        );
      } finally {
        if (alive) setLoading(false);
      }
    };

    loadProblem();

    return () => {
      alive = false;
    };
  }, [problemId, user?.uid]);

  // ── Post a submission to the backend and sync header stats ────────────────
  const postSubmission = useCallback(async (payload) => {
    const res  = await axios.post(`${API_BASE}/problems/${problemId}/submit`, payload);
    const data = res.data || {};
    if (typeof data.newXp === 'number' && typeof setUserData === 'function') {
      setUserData(prev => ({ ...prev, xp: data.newXp, credits: data.newCredits, level: data.newLevel }));
    }
    return data;
  }, [problemId, setUserData]);

  // ── Submit handler ────────────────────────────────────────────────────────
  const handleSubmit = useCallback(async (code, langId, testResults) => {
    const passed    = testResults.filter(r => r.passed).length;
    const total     = testResults.length;
    const allPassed = passed === total && total > 0;
    const bad = testResults.findIndex(r => !r.passed);
    lastFail.current = bad < 0 ? '' : `The player submitted. ${passed} of ${total} tests passed. Test ${bad + 1} failed: for ${String(testResults[bad].input).slice(0, 160)} we expect ${String(testResults[bad].expected).slice(0, 100)}, but your code gave ${String(testResults[bad].output || 'an error').slice(0, 100)}.`;
    const cfg       = getAttemptConfig(attemptNumber);

    const baseXP      = problem?.xpReward     || 100;
    const baseCredits = problem?.creditReward  || 20;
    const xpAwarded   = allPassed ? Math.round(baseXP * cfg.xpMult)      : 0;
    const crAwarded   = allPassed ? Math.round(baseCredits * cfg.crMult) : 0;

    const stars = allPassed
      ? (attemptNumber === 1 ? 3 : attemptNumber <= 3 ? 2 : 1)
      : 0;

    // ── Save attempt record to Firestore (never blocks the submit) ──────────
    const attemptRef  = doc(db, 'userProblemAttempts', `${user.uid}_${problemId}`);
    const newAttempt  = {
      attemptNumber,
      passed:       allPassed,
      passedTests:  passed,
      totalTests:   total,
      xpAwarded,
      crAwarded,
      solutionViewed: cfg.solutionUnlocked,
      hintsUnlocked:  cfg.hintsUnlocked,
      timestamp:      new Date().toISOString(),
    };
    const updatedAttempts = [...allAttempts, newAttempt];
    try {
      await setDoc(attemptRef, {
        userId:       user.uid,
        problemId,
        attemptCount: attemptNumber,
        lastAttempt:  serverTimestamp(),
        solved:       allPassed,
        solvedOnAttempt: allPassed ? attemptNumber : null,
        attempts:     updatedAttempts,
      }, { merge: true });
    } catch (fsErr) {
      console.warn('Could not save attempt record:', fsErr);
    }

    setAllAttempts(updatedAttempts);

    // ── Post to backend ──────────────────────────────────────────────────────
    const payload = {
      userId:      user.uid,
      code,
      language:    langId,
      passed,
      total,
      allPassed,
      stars,
      hintsUsed:   cfg.hintsUnlocked,
      attemptNumber,
      xpMultiplier: cfg.xpMult,
      testResults: testResults.map(r => ({ label: r.label || '', passed: r.passed, time: r.time || null, memory: r.memory || null })),
    };
    lastSubmission.current = { payload, xpAwarded, crAwarded };

    try {
      const data    = await postSubmission(payload);
      const xp      = data.xpAwarded ?? xpAwarded;
      const credits = data.creditsAwarded ?? crAwarded;

      setResult({ allPassed, passed, total, xp, credits, stars, alreadySolved: !!data.alreadySolved });
      setPhase('result');

      return { passed: allPassed, passedCount: passed, total, xp, credits };
    } catch (err) {
      console.error('Submit to backend failed:', err?.response?.status, err?.response?.data || err.message);
      setResult({ allPassed, passed, total, xp: xpAwarded, credits: crAwarded, stars, saveFailed: true });
      setPhase('result');
      return { passed: allPassed, passedCount: passed, total, xp: 0, credits: 0 };
    }
  }, [problemId, user?.uid, attemptNumber, allAttempts, problem, postSubmission]);

  // ── Retry saving a result the server did not receive ──────────────────────
  const handleRetrySave = useCallback(async () => {
    const last = lastSubmission.current;
    if (!last || saving) return;
    setSaving(true);
    try {
      const data = await postSubmission(last.payload);
      setResult(prev => prev && ({
        ...prev,
        saveFailed: false,
        xp:         data.xpAwarded ?? last.xpAwarded,
        credits:    data.creditsAwarded ?? last.crAwarded,
        alreadySolved: !!data.alreadySolved,
      }));
    } catch (err) {
      console.error('Retry save failed:', err?.response?.status, err?.response?.data || err.message);
    } finally {
      setSaving(false);
    }
  }, [postSubmission, saving]);

  // ── Next attempt: straight back to the editor, with the player's code still there ──
  const handleRetry = useCallback(() => {
    setAttemptNumber(n => n + 1);
    setPhase('editor');
    setResult(null);
    if (lastFail.current) laura.onEvent('tested', lastFail.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laura.onEvent]);

  // ── Back button (asks first while coding, since the code would be lost) ──
  const handleBack = useCallback(() => {
    if (phase === 'editor' && !window.confirm('Leave this mission? Your current code will be lost.')) return;
    navigate(-1);
  }, [phase, navigate]);

  // ── Loading / Error ───────────────────────────────────────────────────────
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#0b0f1a', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 16, fontFamily: 'var(--font-ui)' }}>
        <motion.div animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
          style={{ width: 36, height: 36, border: '3px solid #273148', borderTop: '3px solid #35c4e6', borderRadius: '50%' }} />
        <div style={{ color: '#a3acc2', fontSize: 13 }}>Loading mission briefing...</div>
      </div>
    );
  }

  if (error || !problem) {
    return (
      <div style={{ minHeight: '100vh', background: '#0b0f1a', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12, fontFamily: 'var(--font-ui)' }}>
        <div style={{ fontSize: 32 }}>⚠️</div>
        <div style={{ color: '#ff6b6b', fontSize: 15 }}>{error || 'Mission not found.'}</div>
        <BackButton />
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait">

      {/* ── Phase 1: Cinematic intro ── */}
      {phase === 'cinematic' && (
        <motion.div key="cinematic" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <CinematicScene
            problem={problem}
            onReveal={() => setPhase('editor')}
            attemptNumber={attemptNumber}
            attemptConfig={attemptConfig}
            onBack={() => navigate(-1)}
          />
        </motion.div>
      )}

      {/* ── Phase 2 + 3: Code editor (the result screen overlays the same editor) ── */}
      {(phase === 'editor' || phase === 'result') && (
        <motion.div key="editor" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ height: phone ? '100dvh' : '100vh', position: 'relative' }}>
          <div style={{ marginRight: showSidePanel && !phone ? PANEL : 0, height: '100%', transition: 'margin-right 0.3s' }}>
            <CodeEditor
              problem={problem}
              user={user}
              onSubmit={handleSubmit}
              attemptNumber={attemptNumber}
              codeRef={codeRef}
              onEvent={laura.onEvent}
              onPlay={onPlay}
              stage={<MissionStage scene={scene} user={user} userData={userData} accent={getStageColor(problem)} speaking={laura.speaking} full={showtime} onSkip={skipShow} />}
              coach={phone || !showSidePanel ? <LauraStrip laura={laura} onOpen={() => setShowSidePanel(true)} /> : null}
              assistLabel="Laura"
              onHintUsed={() => {}}
              onBack={handleBack}
              onAssist={() => setShowSidePanel(true)}
              fill
              defaultLanguage="python3"
            />
          </div>

          {/* Toggle side panel button */}
          {!phone && <button
            onClick={() => setShowSidePanel(p => !p)}
            aria-label={showSidePanel ? 'Hide Laura' : 'Show Laura'}
            style={{ position: 'fixed', right: showSidePanel ? `calc(${PANEL} + 8px)` : 8, top: '50%', transform: 'translateY(-50%)', background: '#121828', border: '1px solid #273148', borderRadius: 8, color: '#35c4e6', cursor: 'pointer', padding: '8px 6px', zIndex: 31, fontSize: 14, transition: 'right 0.3s' }}
          >
            {showSidePanel ? '→' : '←'}
          </button>}

          {/* Side assist panel */}
          <AnimatePresence>
            {showSidePanel && (
              <SideAssistPanel
                key="side"
                problem={problem}
                attemptNumber={attemptNumber}
                attemptConfig={attemptConfig}
                laura={laura}
                onClose={() => setShowSidePanel(false)}
              />
            )}
          </AnimatePresence>

          {/* Result overlay */}
          {phase === 'result' && result && !showtime && (
            <ResultScreen
              problem={problem}
              result={result}
              attemptNumber={attemptNumber}
              allAttempts={allAttempts}
              onContinue={() => navigate(-1)}
              onRetry={handleRetry}
              onRetrySave={handleRetrySave}
              saving={saving}
            />
          )}
        </motion.div>
      )}

    </AnimatePresence>
  );
}
