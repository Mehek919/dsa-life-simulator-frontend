// src/components/MobileNav.jsx
import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion }                   from 'framer-motion';
import { FEEDBACK_URL, isCodingScreen } from '../FeedbackButton';

const NAV_ITEMS = [
  { path: '/world',       icon: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14M15 6v14', label: 'World'   },
  { path: '/arena',       icon: 'M4 4l12 12M20 4 8 16M14 18l4-4M6 14l4 4M17 17l3 3M7 17l-3 3', label: 'Arena'   },
  { path: '/leaderboard', icon: 'M8 4h8v6a4 4 0 0 1-8 0V4ZM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 14v5M8 20h8', label: 'Ranks'   },
  { path: '/profile',     icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0', label: 'Profile' },
];

export default function MobileNav() {
  const navigate     = useNavigate();
  const { pathname } = useLocation();
  if (isCodingScreen(pathname)) return null;

  return (
    <nav className="fixed bottom-0 inset-x-0 z-[500]
                    flex sm:hidden
                    bg-gray-950/95 backdrop-blur-2xl
                    border-t border-white/10
                    safe-bottom pb-safe">
      {NAV_ITEMS.map((item) => {
        const active = pathname.startsWith(item.path);
        return (
          <motion.button
            key={item.path}
            whileTap={{ scale: 0.88 }}
            onClick={() => navigate(item.path)}
            className={`flex-1 flex flex-col items-center justify-center
                        py-2 gap-0.5 transition-colors relative
                        ${active ? 'text-cyan-400' : 'text-gray-600 hover:text-gray-400'}`}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={item.icon} /></svg>
            <span className="text-xs font-semibold tracking-wide">
              {item.label}
            </span>
            {active && (
              <motion.div
                layoutId="mobile-nav-indicator"
                className="absolute top-0 w-8 h-0.5 bg-cyan-400 rounded-full"
              />
            )}
          </motion.button>
        );
      })}
      <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer"
        className="flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-gray-600 hover:text-gray-400">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4V5Z" /></svg>
        <span className="text-xs font-semibold tracking-wide">Feedback</span>
      </a>
    </nav>
  );
}

// The only back button in the app. Pass `to` for a fixed destination, `onClick`
// for custom behaviour, or nothing to go to the previous page.
export function BackButton({ to, onClick, label = 'Back', style }) {
  const navigate = useNavigate();
  return (
    <button type="button" className="app-back" style={style} onClick={onClick || (() => navigate(to || -1))}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
      {label}
    </button>
  );
}
