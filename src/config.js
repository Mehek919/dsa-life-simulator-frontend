const API_BASE =
  process.env.REACT_APP_API_BASE || 'https://dsa-life-simulator-backend.onrender.com';
export default API_BASE;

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
