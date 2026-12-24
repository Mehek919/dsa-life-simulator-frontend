import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import API_BASE from './config';
export default function AIHintPanel({
  problem,
  user,
  code,
  language,
  isSolved,
  testResults,
  onHintUsed,
}) {
  const [tab, setTab] = useState('review');
  const [hints,     setHints]     = useState([]);
  const [editorial, setEditorial] = useState(null);
  const [review,    setReview]    = useState(null);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');
  const [expanded,  setExpanded]  = useState(false);

  const creditCost = (hints.length + 1) * 5;

  const getHint = async () => {
    if (!user?.uid) return;
    setLoading(true);
    setError('');
    try {
      const res = await axios.post(`${API_BASE}/ai-hints/${problem.id}/hint`, {
        userId:    user.uid,
        code,
        language,
        hintLevel: hints.length + 1,
      });
      setHints(prev => [...prev, res.data.hint]);
      onHintUsed?.();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to get hint');
    }
    setLoading(false);
  };

  const getEditorial = async () => {
    if (!user?.uid || !isSolved) return;
    setLoading(true);
    setError('');
    try {
      const res = await axios.post(`${API_BASE}/ai-hints/${problem.id}/editorial`, {
        userId: user.uid,
      });
      setEditorial(res.data.editorial);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load editorial');
    }
    setLoading(false);
  };

  const getReview = async () => {
    if (!user?.uid || !code) return;
    setLoading(true);
    setError('');
    try {
      const res = await axios.post(`${API_BASE}/ai-hints/${problem.id}/review`, {
        userId:   user.uid,
        code,
        language,
        passed:   testResults?.filter(r => r.passed).length || 0,
        total:    testResults?.length || 0,
      });
      setReview(res.data.review);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to get review');
    }
    setLoading(false);
  };

  const TABS = [
  { key: 'editorial', label: 'Editorial', locked: !isSolved },
  { key: 'review', label: 'AI Review', locked: !code },
 ];

  return (
    <div style={{ fontFamily: 'var(--font-ui)' }}>
      {/* Toggle button */}
      <motion.button
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={() => setExpanded(e => !e)}
        style={{
          width:        '100%',
          background:   expanded ? '#a78bfa22' : '#121828',
          border:       `1px solid ${expanded ? '#a78bfa44' : '#273148'}`,
          borderRadius: 12,
          color:        expanded ? '#a78bfa' : '#a3acc2',
          cursor:       'pointer',
          fontSize:     13, fontWeight: 700,
          padding:      '10px 16px',
          display:      'flex', alignItems: 'center', justifyContent: 'space-between',
          transition:   'all 0.2s',
          marginBottom: expanded ? 0 : 0,
        }}
      >
        <span>AI Assistant</span>
        <span style={{ fontSize: 18 }}>{expanded ? '▲' : '▼'}</span>
      </motion.button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            style={{ overflow: 'hidden' }}
          >
            <div style={{ background: '#121828', border: '1px solid #273148', borderRadius: '0 0 12px 12px', borderTop: 'none', padding: '16px' }}>

              {/* Tabs */}
              <div style={{ display: 'flex', gap: 5, marginBottom: 14 }}>
                {TABS.map(t => (
                  <button key={t.key} onClick={() => !t.locked && setTab(t.key)}
                    style={{
                      flex: 1, background: tab === t.key ? '#a78bfa22' : 'transparent',
                      border: `1px solid ${tab === t.key ? '#a78bfa44' : '#273148'}`,
                      borderRadius: 8, color: t.locked ? '#a3acc2' : tab === t.key ? '#a78bfa' : '#a3acc2',
                      cursor: t.locked ? 'not-allowed' : 'pointer', fontSize: 11, fontWeight: 600,
                      padding: '5px 4px', transition: 'all 0.2s',
                    }}
                  >
                    {t.label}
                    {t.locked && ' 🔒'}
                  </button>
                ))}
              </div>

              {/* Editorial tab */}
              {tab === 'editorial' && (
                <div>
                  {!editorial ? (
                    <div style={{ textAlign: 'center', padding: '12px 0' }}>
                      <div style={{ fontSize: 28, marginBottom: 6 }}>📖</div>
                      <div style={{ color: '#a3acc2', fontSize: 12, lineHeight: 1.5, marginBottom: 12 }}>
                        Full editorial with intuition, approach, and interview tips.
                        <br />Available after solving.
                      </div>
                      <motion.button whileHover={{ scale: 1.02 }} onClick={getEditorial} disabled={loading || !isSolved}
                        style={{ background: isSolved && !loading ? 'linear-gradient(135deg, #35c4e6, #0d47a1)' : '#273148', border: 'none', borderRadius: 8, color: isSolved && !loading ? '#fff' : '#a3acc2', cursor: isSolved && !loading ? 'pointer' : 'not-allowed', fontSize: 12, fontWeight: 700, padding: '9px 20px' }}>
                        {loading ? '⏳ Generating...' : isSolved ? 'Generate Editorial' : 'Solve first'}
                      </motion.button>
                    </div>
                  ) : (
                    <div style={{ maxHeight: 300, overflowY: 'auto' }}>
                      <div style={{ color: '#c9d1e2', fontSize: 12, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>
                        {editorial.content}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Code review tab */}
              {tab === 'review' && (
                <div>
                  {!review ? (
                    <div style={{ textAlign: 'center', padding: '12px 0' }}>
                      <div style={{ fontSize: 28, marginBottom: 6 }}>🤖</div>
                      <div style={{ color: '#a3acc2', fontSize: 12, lineHeight: 1.5, marginBottom: 12 }}>
                        Get a senior engineer's code review — bugs, optimizations, and FAANG interview score.
                      </div>
                      <motion.button whileHover={{ scale: 1.02 }} onClick={getReview} disabled={loading || !code}
                        style={{ background: code && !loading ? 'linear-gradient(135deg, #3ddc97, #35c4e6)' : '#273148', border: 'none', borderRadius: 8, color: code && !loading ? '#fff' : '#a3acc2', cursor: code && !loading ? 'pointer' : 'not-allowed', fontSize: 12, fontWeight: 700, padding: '9px 20px' }}>
                        {loading ? '⏳ Reviewing...' : 'Review My Code'}
                      </motion.button>
                    </div>
                  ) : (
                    <div style={{ maxHeight: 300, overflowY: 'auto' }}>
                      <div style={{ color: '#c9d1e2', fontSize: 12, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>
                        {review}
                      </div>
                      <button onClick={() => setReview(null)}
                        style={{ marginTop: 10, background: 'transparent', border: '1px solid #273148', borderRadius: 8, color: '#a3acc2', cursor: 'pointer', fontSize: 11, padding: '5px 12px' }}>
                        Re-review
                      </button>
                    </div>
                  )}
                </div>
              )}

              {error && (
                <div style={{ color: '#ff6b6b', fontSize: 11, marginTop: 8, textAlign: 'center' }}>{error}</div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
