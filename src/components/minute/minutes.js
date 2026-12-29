import { lazy } from 'react';

// Every roadmap problem that has a One Minute story.
// To add one: write a story file in this folder, then add a line with the roadmap problem's id.
export const MINUTES = {
  'ms-two-sum':           { title: 'Love at First Sum',    mood: 'love',  Story: lazy(() => import('./LoveMachine')) },
  'ms-valid-parentheses': { title: 'Gerald Wants to Swim', mood: 'pool',  Story: lazy(() => import('./DuckSocks')) },
  'ms-binary-search':     { title: '10% Battery',          mood: 'night', Story: lazy(() => import('./PhoneHunt')) },
};
export const hasMinute = (id) => !!MINUTES[id];

const KEY = 'dls-minutes-seen';
const readSeen = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } };
export const seenMinute = (id) => readSeen().includes(id);
export const markSeen = (id) => { try { localStorage.setItem(KEY, JSON.stringify([...new Set([...readSeen(), id])])); } catch (e) { /* private window */ } };
