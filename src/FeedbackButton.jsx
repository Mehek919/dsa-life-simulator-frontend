import React from 'react';
import { useLocation } from 'react-router-dom';
import { INSTAGRAM_URL } from './config';

// 🔁 Replace this with your actual Google Form or Typeform URL
export const FEEDBACK_URL = 'https://forms.gle/bhZ2oU8TUCXjzDS37';

// Signed-in players on phones get this in the bottom nav instead, so it never covers a button.
// Full screen coding pages. They have their own Back button and need the whole phone screen.
export const isCodingScreen = (pathname) => /^\/(solve|roadmap-solve|assessment|assessment-portal)\//i.test(pathname);

export default function FeedbackButton({ inNav }) {
  const { pathname } = useLocation();
  // Coding and interview screens use the bottom right corner for their own buttons
  if (isCodingScreen(pathname) || /^\/(mock-interview|incident|team-sim|code-review|contest\/.)/i.test(pathname)) return null;
  return (
    <div className={`${inNav ? 'hidden sm:flex' : 'flex'} fixed right-4 bottom-4 z-50 items-center gap-2`}>
    <a className="hidden sm:inline-flex items-center justify-center px-3 rounded-full border border-gray-800 bg-gray-900 text-gray-300 hover:border-pink-400 hover:text-pink-400"
      href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" aria-label="Follow us on Instagram" title="Follow us on Instagram">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.3" cy="6.7" r=".6" fill="currentColor" /></svg>
    </a>
    <a className="inline-flex items-center gap-2 px-4 rounded-full border border-gray-800 bg-gray-900 text-gray-300 text-sm font-semibold hover:border-cyan-400 hover:text-cyan-400"
      href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4V5Z" /></svg>
      Feedback
    </a>
    </div>
  );
}
