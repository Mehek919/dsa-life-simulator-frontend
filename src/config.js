import axios from 'axios';

const API_BASE =
  process.env.REACT_APP_API_BASE || 'https://dsa-life-simulator-backend.onrender.com';
export default API_BASE;

// The site's Instagram account. Change the name here and every link on the site follows.
export const INSTAGRAM = 'dsa_life_simulator';
export const INSTAGRAM_URL = `https://www.instagram.com/${INSTAGRAM}/`;

// ── If the server is asleep or restarting, wait and try again instead of showing an error ──
// Only for loading data (GET), so nothing is ever submitted twice. Gives up after about a minute.
const RETRY_WAITS = [2000, 4000, 7000, 10000, 15000, 20000];
axios.interceptors.response.use(undefined, async (error) => {
  const req = error.config;
  const status = error.response?.status;
  const serverAway = !error.response || [502, 503, 504].includes(status);
  const ours = String(req?.url || '').startsWith(API_BASE);
  if (!req || !ours || !serverAway || axios.isCancel(error) || String(req.method).toLowerCase() !== 'get') throw error;
  const tries = req.tries || 0;
  if (tries >= RETRY_WAITS.length || navigator.onLine === false) throw error;
  await new Promise((r) => setTimeout(r, RETRY_WAITS[tries]));
  if (req.signal?.aborted) throw error;
  return axios({ ...req, tries: tries + 1 });
});

// ── Player progress: the one place for these numbers, so all screens agree ──
export const XP_PER_LEVEL = 500; // same as XP_PER_LEVEL in the backend problems.js
export const levelFromXp = (xp) => Math.floor((Number(xp) || 0) / XP_PER_LEVEL) + 1;

// The battle zones open after this many solved problems. The world map and the pages use the same rule.
export const UNLOCK_AT = 3;
export const countSolved = (userData, progress) =>
  Math.max(userData?.problemsSolved || 0, Object.values(progress || {}).filter((p) => p?.solved).length);

// What other players see: first name and one letter, never the full name or an email address.
// The backend leaderboard uses the same rule.
export const publicName = (name) => {
  const [first, ...rest] = String(name || '').split('@')[0].split(/[\s._]+/).filter(Boolean);
  if (!first) return 'Player';
  return rest.length ? `${first} ${[...rest[rest.length - 1]][0].toUpperCase()}.` : first;
};

// [name, lowest ELO, colour]. Everyone starts at 1000 ELO, which is Bronze.
export const ELO_TIERS = [
  ['Bronze', 0, '#c98a52'], ['Silver', 1100, '#b8c4d6'], ['Gold', 1250, '#f2c14e'],
  ['Platinum', 1400, '#5fd3c6'], ['Diamond', 1600, '#6aa8ff'], ['Legend', 1850, '#c084fc'],
];
export const eloTierIndex = (elo) => ELO_TIERS.reduce((best, tier, i) => (elo >= tier[1] ? i : best), 0);
