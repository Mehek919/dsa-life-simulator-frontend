import React from 'react';
import { BackButton } from './components/MobileNav';
import { useNavigate } from 'react-router-dom';
const topics = [
  { name: 'Array', glyph: '[ ]' }, { name: 'Linked List', glyph: 'o→o' }, { name: 'Stack', glyph: '|≡|' }, { name: 'Queue', glyph: '→≡→' },
  { name: 'Tree', glyph: '/\\' }, { name: 'Graph', glyph: 'o-o' }, { name: 'Dynamic Programming', glyph: 'f(n)' },
];
function Home({ user }) {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen text-white font-sans">

      <div className="max-w-4xl mx-auto px-4 pt-4"><BackButton to="/world" /></div>

      {/* Hero */}
      <div className="flex flex-col items-center px-4 pt-10 pb-6 text-center">
        <h1 className="mb-3">
          Welcome back, {user.displayName?.split(' ')[0]}!
        </h1>
        <p className="text-gray-400 text-sm sm:text-base max-w-md">
          Pick a DSA topic below to start your assessment
        </p>
      </div>

      {/* Topic Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4
                      px-4 pb-12 max-w-4xl mx-auto">
        {topics.map((t) => (
          <button
            type="button"
            key={t.name}
            onClick={() => navigate('/assessment/' + encodeURIComponent(t.name))}
            className="bg-gray-900 border border-gray-800 rounded-2xl p-4 sm:p-6 text-center transition-colors hover:border-cyan-400 flex flex-col items-center justify-center min-h-[100px]"
          >
            <div className="text-xl mb-2 font-mono text-cyan-400" aria-hidden="true">{t.glyph}</div>
            {/* ✅ break-words prevents long names from overflowing */}
            <div className="font-bold text-xs sm:text-sm leading-tight
                            break-words w-full text-center">
              {t.name}
            </div>
          </button>
        ))}
      </div>

    </div>
  );
}
export default Home;
