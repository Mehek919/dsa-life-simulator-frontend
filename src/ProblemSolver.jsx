import React, { useEffect, useState } from 'react';
import { BackButton } from './components/MobileNav';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import API_BASE from './config';
import CodeEditor from './CodeEditor';
import OneMinute from './components/minute/OneMinute';
import { hasMinute, seenMinute } from './components/minute/minutes';

export default function ProblemSolver({ user, userData, setUserData, mode = "odyssey", }) {
  const { problemId } = useParams();
  const navigate = useNavigate();

  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // The one minute story plays before the problem the first time, or when opened from the roadmap's play button
  const [params] = useSearchParams();
  const [story, setStory] = useState(() => mode === 'roadmap' && hasMinute(problemId) && (params.has('minute') || !seenMinute(problemId)));

  useEffect(() => {
    async function loadProblem() {
      if (!problemId) {
        setError('Missing problem id.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');
      setProblem(null);

      try {
        const safeId = encodeURIComponent(problemId);
        const endpoint =
          mode === "roadmap"
            ? `${API_BASE}/roadmap-problems/${safeId}`
            : `${API_BASE}/problems/${safeId}`;

        const res = await axios.get(endpoint);

        if (res.data?.problem) {
          setProblem(res.data.problem);
        } else {
          setError(`Problem not found: ${problemId}`);
        }
      } catch (err) {
        console.error('Problem load error:', {
          problemId,
          url: `${API_BASE}/problems/${problemId}`,
          status: err.response?.status,
          data: err.response?.data,
          message: err.message,
        });

        const status = err.response?.status;
        const backendMsg = err.response?.data?.error;

        if (status === 404) {
          setError(`Problem not found in backend: ${problemId}`);
        } else if (backendMsg) {
          setError(`Backend error: ${backendMsg}`);
        } else {
          setError(`Failed to load problem: ${problemId}`);
        }
      } finally {
        setLoading(false);
      }
    }

    loadProblem();
  }, [problemId]);

  const handleSubmit = async (code, langId, testResults) => {
    if (!user?.uid) return { passed: false };

    const passed = testResults.filter(r => r.passed).length;
    const total = testResults.length;
    const allPassed = passed === total && total > 0;

    try {
      const safeId = encodeURIComponent(problemId);

      const res = await axios.post(`${API_BASE}/problems/${safeId}/submit`, {
        userId: user.uid,
        code,
        language: langId,
        passed,
        total,
        allPassed,
        testResults: testResults.map(r => ({
          label: r.label || '',
          passed: r.passed,
          time: r.time || null,
          memory: r.memory || null,
        })),
      });

      const data = res.data || {};

      if (data.newXp !== undefined && typeof setUserData === 'function') {
        setUserData(prev => ({
          ...prev,
          xp: data.newXp,
          credits: data.newCredits,
          level: data.newLevel,
        }));
      }

      return {
        passed: allPassed,
        passedCount: passed,
        total,
        xp: data.xpAwarded || 0,
        credits: data.creditsAwarded || 0,
        newXp: data.newXp,
        newLevel: data.newLevel,
      };
    } catch (err) {
      console.error('Submit error:', err.response?.data || err.message);
      return {
        passed: allPassed,
        passedCount: passed,
        total,
        xp: 0,
        credits: 0,
      };
    }
  };

  const goBack = () => {
    if (!window.confirm('Leave this problem? Your current code will be lost.')) return;
    navigate(mode === 'roadmap' ? '/roadmap' : '/game');
  };

  // The problem keeps loading behind the story
  if (story) return <OneMinute id={problemId} onDone={() => setStory(false)} />;

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh',
        background: '#0b0f1a',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#a3acc2',
        fontFamily: 'var(--font-ui)',
        flexDirection: 'column',
        gap: 16,
      }}>
        <div style={{
          width: 32,
          height: 32,
          border: '3px solid #273148',
          borderTop: '3px solid #35c4e6',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
        }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <span style={{ fontSize: 14 }}>Loading problem...</span>
      </div>
    );
  }

  if (error || !problem) {
    return (
      <div style={{
        minHeight: '100vh',
        background: '#0b0f1a',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#ff6b6b',
        fontFamily: 'var(--font-ui)',
        flexDirection: 'column',
        gap: 16,
        padding: 24,
        textAlign: 'center',
      }}>
        <div style={{ fontSize: 36 }}>⚠️</div>

        <div style={{ fontSize: 16, fontWeight: 700 }}>
          {error || 'Problem not found.'}
        </div>

        <div style={{ color: '#a3acc2', fontSize: 12, maxWidth: 520 }}>
          Please go back and open it again. If it keeps failing, tell us with the Feedback button.
        </div>

        <BackButton />
      </div>
    );
  }

  return (
    <CodeEditor
      problem={problem}
      user={user}
      onSubmit={handleSubmit}
      onBack={goBack}
      defaultLanguage="python3"
    />
  );
}
