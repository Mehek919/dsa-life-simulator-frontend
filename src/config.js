const API_BASE =
  process.env.REACT_APP_API_BASE || 'https://dsa-life-simulator-backend.onrender.com';
export default API_BASE;

// ── Player progress: the one place for these numbers, so all screens agree ──
export const XP_PER_LEVEL = 500; // same as XP_PER_LEVEL in the backend problems.js
export const levelFromXp = (xp) => Math.floor((Number(xp) || 0) / XP_PER_LEVEL) + 1;

// [name, lowest ELO, colour]. Everyone starts at 1000 ELO, which is Bronze.
export const ELO_TIERS = [
  ['Bronze', 0, '#c98a52'], ['Silver', 1100, '#b8c4d6'], ['Gold', 1250, '#f2c14e'],
  ['Platinum', 1400, '#5fd3c6'], ['Diamond', 1600, '#6aa8ff'], ['Legend', 1850, '#c084fc'],
];
export const eloTierIndex = (elo) => ELO_TIERS.reduce((best, tier, i) => (elo >= tier[1] ? i : best), 0);
