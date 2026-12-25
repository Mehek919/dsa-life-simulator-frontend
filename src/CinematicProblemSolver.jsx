import React, { useEffect, useState, useRef, useCallback } from 'react';
import { BackButton } from './components/MobileNav';
import { CountUp, celebrate, calmMotion } from './components/GameFeel';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import axios from 'axios';
import API_BASE from './config';
import CodeEditor, { useIsPhone, Villain, villainOf } from './CodeEditor';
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
// PICK YOUR WEAPON: the player guesses the idea before seeing the memory hook.
// Right answers come from the mission's tags. A right guess starts the fight with a free hit.
// ─────────────────────────────────────────────────────────────────────────────
const WEAPONS = {
  'Hash Table': 'Hash Map', 'Binary Search': 'Binary Search', 'Two Pointers': 'Two Pointers', 'Sliding Window': 'Sliding Window',
  Stack: 'Stack', Heap: 'Heap', BFS: 'BFS', DFS: 'DFS', 'Dynamic Programming': 'Dynamic Programming', Greedy: 'Greedy',
  Backtracking: 'Backtracking', 'Union Find': 'Union Find', Trie: 'Trie', 'Topological Sort': 'Topological Sort', Sorting: 'Sorting', 'Bit Manipulation': 'Bit Manipulation',
};
function weaponsFor(problem) {
  const fits = (problem.tags || []).filter(t => WEAPONS[t]);
  if (!fits.length) return null;
  const order = (t) => [...`${problem.id}${t}`].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const others = Object.keys(WEAPONS).filter(t => !fits.includes(t)).sort((a, b) => order(a) - order(b)).slice(0, 3);
  return { answer: fits[0], options: [fits[0], ...others].sort((a, b) => order(a) - order(b)) };
}

function WeaponPick({ problem, picked, onPick }) {
  const pick = weaponsFor(problem);
  const right = picked === pick.answer;
  return (
    <div style={{ background: '#121828', border: '1px solid #f2c14e44', borderRadius: 12, padding: '14px 18px', marginBottom: 20 }}>
      <div style={{ color: '#f2c14e', fontSize: 14, fontWeight: 800, marginBottom: 10 }}>⚔ Pick your weapon. Which one would you try first?</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {pick.options.map(o => {
          const good = picked && o === pick.answer, bad = picked === o && !good;
          return (
            <button key={o} type="button" disabled={!!picked} onClick={() => onPick(o, o === pick.answer)}
              style={{ minHeight: 44, padding: '0 16px', borderRadius: 10, cursor: picked ? 'default' : 'pointer', fontSize: 14, fontWeight: 700, fontFamily: 'inherit',
                background: good ? '#3ddc9722' : bad ? '#ff6b6b22' : '#1b2338', border: `1px solid ${good ? '#3ddc97' : bad ? '#ff6b6b' : '#33405e'}`, color: good ? '#3ddc97' : bad ? '#ffa3a3' : '#eef1f8', opacity: picked && !good && !bad ? 0.5 : 1 }}>
              {good ? '✓ ' : bad ? '✕ ' : ''}{WEAPONS[o]}
            </button>
          );
        })}
      </div>
      {picked && (
        <div role="status" style={{ marginTop: 12, fontSize: 14, lineHeight: 1.6, color: '#c9d1e2' }}>
          <strong style={{ color: right ? '#3ddc97' : '#f2c14e' }}>{right ? 'Good eye! You start with a free hit.' : `This mission is built around ${WEAPONS[pick.answer]}.`}</strong>
          {problem.memoryHook && <div style={{ color: '#c8a8f7', marginTop: 4 }}>{problem.memoryHook}</div>}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// CINEMATIC SCENE (intro)
// ─────────────────────────────────────────────────────────────────────────────
function CinematicScene({ problem, onReveal, attemptNumber, attemptConfig, onBack }) {
  const [weapon, setWeapon] = useState({ picked: '', right: false });
  const hasPick = !!weaponsFor(problem);
  const briefing = problem.missionBriefing || {};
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
            <motion.div animate={calmMotion() ? {} : { y: [0, -5, 0], rotate: [0, -3, 3, 0] }} transition={{ duration: 3, repeat: Infinity }}>
              <Villain name={villainOf(problem)} size={72} mood="smug" />
            </motion.div>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: '#a3acc2', fontSize: 12 }}>You are fighting</div>
              <div style={{ color: 'var(--app-ink)', fontSize: 19, fontWeight: 900, lineHeight: 1.25 }}>{villainOf(problem)}</div>
              {briefing.objective && <div style={{ color: '#f2c14e', fontSize: 13, lineHeight: 1.45, marginTop: 3 }}>🎯 {briefing.objective}</div>}
            </div>
          </div>
          <p style={{ color: 'var(--app-ink)', fontSize: 16, lineHeight: 1.7, margin: 0, maxWidth: '65ch' }}>
            {problem.cinematicStory || problem.description || ''}
          </p>
        </motion.div>

        {/* Pick your weapon, or the memory hook when the mission has no clear tool */}
        {hasPick && <WeaponPick problem={problem} picked={weapon.picked} onPick={(picked, right) => setWeapon({ picked, right })} />}
        <AnimatePresence>
          {!hasPick && (problem.memoryHook || problem.pattern) && (
            <motion.div key="hook" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              style={{ background: '#121828', border: '1px solid #a78bfa33', borderRadius: 12, padding: '14px 18px', marginBottom: 20 }}>
              <div style={{ color: '#a78bfa', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', marginBottom: 6 }}>Memory Hook</div>
              <div style={{ color: '#c8a8f7', fontSize: 13, lineHeight: 1.6 }}>{problem.memoryHook || problem.pattern}</div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Reveal button */}
        <motion.button key="reveal" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              onClick={() => onReveal(weapon.right)}
              style={{ width: '100%', background: 'var(--app-accent)', border: 0, borderRadius: 12, color: 'var(--app-accent-ink)', cursor: 'pointer', fontSize: 16, fontWeight: 700, padding: '14px 0', boxShadow: `0 0 20px ${companyColor}33` }}>
              {attemptNumber > 1 ? `Attempt #${attemptNumber}: Start the Fight` : 'Start the Fight'}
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
  const closeCall  = !passed && result.total > 1 && result.passed === result.total - 1;
  useEffect(() => { if (passed) celebrate(); }, [passed]);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      style={{ position: 'fixed', inset: 0, background: '#0b0f1acc', backdropFilter: 'blur(12px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 24, fontFamily: 'var(--font-ui)' }}>

      <motion.div initial={{ scale: 0.85, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', damping: 22 }}
        style={{ background: '#121828', border: passed ? '1px solid #3ddc9744' : '1px solid #ff6b6b33', borderRadius: 20, padding: 28, maxWidth: 480, width: '100%', maxHeight: '90vh', overflowY: 'auto' }}>

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 1, repeat: passed ? 3 : 0 }}
            style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}><Villain name={villainOf(problem)} size={76} mood={passed ? 'ko' : closeCall ? 'shock' : 'smug'} /></motion.div>
          <h2 style={{ color: passed ? '#3ddc97' : '#ff6b6b', fontSize: 20, fontWeight: 900, margin: '0 0 6px' }}>
            {passed ? `You beat ${villainOf(problem)}!` : closeCall ? 'So close! One test left.' : `${villainOf(problem)} is still standing`}
          </h2>
          <div style={{ color: '#a3acc2', fontSize: 13 }}>{passed ? `All tests passed on attempt #${attemptNumber}` : 'Your code is still there. Go back and finish the fight.'}</div>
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

        {/* How the fight went */}
        {passed && result.fight && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              {[
                [`${Math.floor(result.fight.seconds / 60)}:${String(result.fight.seconds % 60).padStart(2, '0')}`, 'Time'],
                [result.fight.combo, 'Hits in a row'],
                [result.fight.blocks, 'Attacks blocked'],
              ].map(([value, label]) => (
                <div key={label} style={{ background: '#ffffff08', border: '1px solid #ffffff14', borderRadius: 10, padding: '10px 6px', textAlign: 'center' }}>
                  <div style={{ color: '#f2c14e', fontSize: 20, fontWeight: 900 }}>{value}</div>
                  <div style={{ color: '#a3acc2', fontSize: 12 }}>{label}</div>
                </div>
              ))}
            </div>
            {result.fight.newBest && <div style={{ color: '#3ddc97', fontSize: 13, fontWeight: 700, textAlign: 'center', marginTop: 8 }}>New best time on this mission!</div>}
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
            <div style={{ color: '#a3acc2', fontSize: 12, marginTop: 4 }}>{problem.memoryHook}</div>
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
              Hit It Again (A#{attemptNumber + 1})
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
// SIDE PANEL — hints + solution (rendered alongside editor)
// ─────────────────────────────────────────────────────────────────────────────
function SideAssistPanel({ problem, attemptNumber, attemptConfig, onClose }) {
  const phone = useIsPhone();
  const [tab, setTab] = useState(phone ? 'hints' : 'problem'); // a phone opens this with its Hints button
  const tabs = ['problem', 'hints', ...(attemptConfig.solutionUnlocked ? ['solution'] : [])];

  return (
    <motion.div initial={{ x: 320, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 320, opacity: 0 }}
      transition={{ type: 'spring', damping: 24, stiffness: 260 }}
      style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: phone ? '100%' : 320, background: '#121828', borderLeft: '1px solid #273148', zIndex: 30, display: 'flex', flexDirection: 'column', fontFamily: 'var(--font-ui)' }}>

      {/* Header */}
      <div style={{ padding: '12px 14px', borderBottom: '1px solid #273148', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ color: '#ccc', fontSize: 13, fontWeight: 700 }}>{problem.title}</div>
          <div style={{ color: getAttemptConfig(attemptNumber).color, fontSize: 11, marginTop: 2 }}>
            Attempt #{attemptNumber} · {getAttemptConfig(attemptNumber).badge}
          </div>
        </div>
        <button onClick={onClose} aria-label="Close the panel" style={{ background: 'none', border: 'none', color: '#a3acc2', cursor: 'pointer', fontSize: 18, minWidth: 44, minHeight: 44, flexShrink: 0 }}>✕</button>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid #273148' }}>
        {tabs.map(t => (
          <button key={t} onClick={() => setTab(t)}
            style={{ flex: 1, background: 'none', border: 'none', borderBottom: tab === t ? '2px solid #35c4e6' : '2px solid transparent', color: tab === t ? '#35c4e6' : '#a3acc2', cursor: 'pointer', fontSize: 12, fontWeight: 700, padding: '8px 4px', textTransform: 'capitalize' }}>
            {t === 'problem' ? 'Problem' : t === 'hints' ? `Hints` : 'Solution'}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {tab === 'problem' && (
          <>
            <XPDecayBar attemptNumber={attemptNumber} baseXP={problem.xpReward || 100} baseCredits={problem.creditReward || 20} />
            <div style={{ background: '#ffffff06', border: '1px solid #ffffff0a', borderRadius: 10, padding: '12px' }}>
              <div style={{ color: '#ccc', fontSize: 13, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{problem.description}</div>
            </div>
            {problem.examples?.map((ex, i) => (
              <div key={i} style={{ background: '#ffffff06', border: '1px solid #ffffff0a', borderRadius: 8, padding: '10px 12px' }}>
                <div style={{ color: '#a3acc2', fontSize: 11, fontWeight: 700, marginBottom: 4 }}>Example {i + 1}</div>
                <div style={{ color: '#a8d8a8', fontSize: 12 }}>Input: {ex.input}</div>
                <div style={{ color: '#f0c060', fontSize: 12 }}>Output: {ex.output}</div>
              </div>
            ))}
            {problem.constraints && (
              <div style={{ background: '#ffffff06', border: '1px solid #ffffff0a', borderRadius: 8, padding: '10px 12px' }}>
                <div style={{ color: '#a3acc2', fontSize: 11, fontWeight: 700, marginBottom: 4 }}>Constraints</div>
                {problem.constraints.map((c, i) => <div key={i} style={{ color: '#a3acc2', fontSize: 12 }}>• {c}</div>)}
              </div>
            )}
          </>
        )}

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
  const [showSidePanel, setShowSidePanel] = useState(false); // the question is already on the left, so this starts closed
  const [firstStrike,   setFirstStrike]   = useState(false); // picked the right weapon in the briefing
  const [saving,        setSaving]        = useState(false);
  const lastSubmission = useRef(null); // last payload sent to the backend, kept so a failed save can be retried

  const attemptConfig = getAttemptConfig(attemptNumber);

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
  const handleSubmit = useCallback(async (code, langId, testResults, fightStats) => {
    const passed    = testResults.filter(r => r.passed).length;
    const total     = testResults.length;
    const allPassed = passed === total && total > 0;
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
    const fight = allPassed && fightStats?.startedAt ? { seconds: Math.round((Date.now() - fightStats.startedAt) / 1000), blocks: fightStats.blocks, combo: fightStats.combo } : null;
    if (fight) {
      try { // the player's best time on this mission, kept on this device
        const key = `evo-best:${user.uid}:${problemId}`, best = Number(localStorage.getItem(key)) || 0;
        fight.newBest = best > 0 && fight.seconds < best;
        if (!best || fight.newBest) localStorage.setItem(key, String(fight.seconds));
        fight.best = best;
      } catch (e) { /* private window */ }
    }
    // Saved straight away; only the result screen waits, so the final hit can be seen.
    const showAt = Date.now() + (allPassed && !calmMotion() ? 1500 : 0);
    const finalHit = () => new Promise(done => setTimeout(done, Math.max(0, showAt - Date.now())));

    try {
      const data    = await postSubmission(payload);
      const xp      = data.xpAwarded ?? xpAwarded;
      const credits = data.creditsAwarded ?? crAwarded;
      await finalHit();

      setResult({ fight, allPassed, passed, total, xp, credits, stars, alreadySolved: !!data.alreadySolved });
      setPhase('result');

      return { passed: allPassed, passedCount: passed, total, xp, credits };
    } catch (err) {
      console.error('Submit to backend failed:', err?.response?.status, err?.response?.data || err.message);
      await finalHit();
      setResult({ fight, allPassed, passed, total, xp: xpAwarded, credits: crAwarded, stars, saveFailed: true });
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
  }, []);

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
            onReveal={(right) => { setFirstStrike(right); setPhase('editor'); }}
            attemptNumber={attemptNumber}
            attemptConfig={attemptConfig}
            onBack={() => navigate(-1)}
          />
        </motion.div>
      )}

      {/* ── Phase 2 + 3: Code editor (the result screen overlays the same editor) ── */}
      {(phase === 'editor' || phase === 'result') && (
        <motion.div key="editor" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ height: phone ? '100dvh' : '100vh', position: 'relative' }}>
          <div style={{ marginRight: showSidePanel && !phone ? 320 : 0, height: '100%', transition: 'margin-right 0.3s' }}>
            <CodeEditor
              problem={problem}
              user={user}
              onSubmit={handleSubmit}
              battle
              firstStrike={firstStrike}
              attemptNumber={attemptNumber}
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
            aria-label={showSidePanel ? 'Hide the mission panel' : 'Show the mission panel'}
            style={{ position: 'fixed', right: showSidePanel ? 330 : 8, top: '50%', transform: 'translateY(-50%)', background: '#121828', border: '1px solid #273148', borderRadius: 8, color: '#35c4e6', cursor: 'pointer', padding: '8px 6px', zIndex: 31, fontSize: 14, transition: 'right 0.3s' }}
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
                onClose={() => setShowSidePanel(false)}
              />
            )}
          </AnimatePresence>

          {/* Result overlay */}
          {phase === 'result' && result && (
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
