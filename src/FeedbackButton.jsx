import React from 'react';
import { useLocation } from 'react-router-dom';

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
    <a className={`${inNav ? 'hidden sm:inline-flex' : 'inline-flex'} fixed right-4 bottom-4 z-50 items-center gap-2 px-4 rounded-full border border-gray-800 bg-gray-900 text-gray-300 text-sm font-semibold hover:border-cyan-400 hover:text-cyan-400`}
      href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4V5Z" /></svg>
      Feedback
    </a>
  );
}
