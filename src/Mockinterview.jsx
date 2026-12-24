import React, { useState, useEffect, useCallback, useRef } from 'react';
import { BackButton } from './components/MobileNav';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { getAuth } from 'firebase/auth';
import API_BASE from './config';
import CodeEditor from './CodeEditor';
import { LiveObserverPanel, IntegrityReport } from './InterviewObserver';
import { HiringReportPanel, downloadHiringReportPDF } from './HiringReport';
import { getExperience, EXPERIENCE_KEYS } from './companyExperience';
import AINativeIDE from './AINativeIDE';
import InterviewReplay from './InterviewReplay';
import ArrivalSequence from './ArrivalSequence';
import InterviewScene from './InterviewScene';
import ReviewingScreen from './ReviewingScreen';
import InterviewSetup from './InterviewSetup';
// Every mock-interview backend route requires a verified Firebase ID token
// in the Authorization header. This helper fetches a fresh token for the
// currently signed in user and returns the header object to spread into
// an axios or fetch call.
async function getAuthHeaders() {
  const auth = getAuth();
  if (!auth.currentUser) return {};
  const token = await auth.currentUser.getIdToken();
  return { Authorization: `Bearer ${token}` };
}
const CONFIGS = {
  google:    { company:'Google',    logo:'🔍', color:'#4285f4', duration:45, desc:'Optimal solutions + complexity analysis' },
  amazon:    { company:'Amazon',    logo:'📦', color:'#ff9900', duration:55, desc:'Leadership Principles + scalable, tested code' },
  meta:      { company:'Meta',      logo:'🌐', color:'#0081fb', duration:35, desc:'Speed + graphs + DP problems'             },
  microsoft: { company:'Microsoft', logo:'🪟', color:'#00a4ef', duration:45, desc:'Collaborative + communication focused'    },
  apple:     { company:'Apple',     logo:'🍎', color:'#a2aaad', duration:45, desc:'Elegant production-quality code'          },
  general:   { company:'General',   logo:'💻', color:'#a78bfa', duration:60, desc:'Mixed difficulty fundamentals'            },
  oracle:      { company:'Oracle',     logo:'🗄️', color:'#f2564b', duration:60, desc:'Medium coding + design, Java/SQL fundamentals' },
  adobe:       { company:'Adobe',      logo:'🎨', color:'#ff5a4f', duration:60, desc:'DSA first, then core CS and design' },
  salesforce:  { company:'Salesforce', logo:'☁️', color:'#2fa8f0', duration:60, desc:'Technical skill + quality + company values' },
  broadcom:    { company:'Broadcom',   logo:'📡', color:'#e0313f', duration:60, desc:'C, pointers, bits, memory and OS' },
  stripe:      { company:'Stripe',     logo:'💳', color:'#8f86ff', duration:45, desc:'One practical problem that grows new requirements' },
  paypal:      { company:'PayPal',     logo:'💰', color:'#3b8ff0', duration:60, desc:'DSA + language fundamentals, explain as you go' },
  'ant group': { company:'Ant Group',  logo:'🐜', color:'#1fbf6a', duration:60, desc:'Java, concurrency, microservices, databases' },
  adyen:       { company:'Adyen',      logo:'🟩', color:'#2bd17e', duration:60, desc:'Practical engineering, not LeetCode puzzles' },
  wise:        { company:'Wise',       logo:'🌍', color:'#9fe870', duration:60, desc:'Pair programming on one real-world problem' },
  accenture:   { company:'Accenture',  logo:'🏛️', color:'#b47cff', duration:20, desc:'Short interview: basics, projects, communication' },
  tcs:         { company:'TCS',        logo:'🏦', color:'#4f86f7', duration:45, desc:'Technical, managerial, then HR' },
  infosys:     { company:'Infosys',    logo:'🏢', color:'#3fa3e0', duration:60, desc:'DSA + core CS, interrupted to test your thinking' },
  capgemini:   { company:'Capgemini',  logo:'🔷', color:'#2bb7e8', duration:30, desc:'Basics and your resume, after the assessments' },
  cognizant:   { company:'Cognizant',  logo:'🔹', color:'#3d7bf0', duration:45, desc:'Coding, SQL, OOP and your projects' },
  tesla:       { company:'Tesla',      logo:'⚡', color:'#ff4b4b', duration:60, desc:'Defend your past decisions, then live coding' },
  nvidia:      { company:'NVIDIA',     logo:'🟢', color:'#86c440', duration:45, desc:'C/C++, OS, concurrency and memory' },
  qualcomm:    { company:'Qualcomm',   logo:'📶', color:'#4a7cff', duration:60, desc:'Embedded C, OS/RTOS, then your resume' },
  bosch:       { company:'Bosch',      logo:'⚙️', color:'#ff5a5a', duration:60, desc:'C, OOP and data structures + project depth' },
  'li auto':   { company:'Li Auto',    logo:'🚗', color:'#4fd1c5', duration:60, desc:'Algorithms + design for connected vehicles' },
};
function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
const TOPICS = [
  'Array',
  'String',
  'Linked List',
  'Tree',
  'Graph',
  'DP',
  'Hash Table',
  'Stack',
  'Heap',
  'Binary Search',
  'Sorting',
  'Sliding Window',
  'Matrix',
  'DFS',
  'BFS',
];
// ── Voice Interview Component ─────────────────────────────────────────────────
const NO_MESSAGES = [];
// "Behavioral Interview", "Google Coding Interview", "Recruiter Call". Never just "General Interview".
const ROUND_NAMES = {
  coding: 'Coding', behavioral: 'Behavioral', 'system-design': 'System Design', frontend: 'Frontend', 'db-debug': 'Database Debugging',
  'api-integration': 'API Design', 'cloud-arch': 'Cloud Architecture', 'distributed-systems': 'Distributed Systems', 'ai-fluency': 'AI Fluency',
  'ai-native': 'AI-Native', autonomous: 'Autonomous AI', personalized: 'Personalized', voice: 'Voice', 'technical-screening': 'Technical Screening',
  'recruiter-call': 'Recruiter Call', 'management-round': 'Management Round',
};
const interviewTitle = (type, company) => {
  const name = ROUND_NAMES[type] || 'Mock';
  const companyName = ['coding', 'behavioral', 'system-design'].includes(type) && company !== 'general' ? CONFIGS[company]?.company || '' : '';
  return `${companyName} ${name}${/(Call|Round)$/.test(name) ? '' : ' Interview'}`.trim();
};
// Rounds that are a conversation. All others use the code editor with the interviewer beside it.
const TALK_TYPES = [
  'behavioral', 'system-design', 'recruiter-call', 'management-round', 'technical-screening', 'ai-fluency', 'personalized',
  'voice', 'autonomous', 'db-debug', 'api-integration', 'cloud-arch', 'distributed-systems',
];

function VoiceInterview({ chatMsgs, chatLoading, chatEndRef, askInterviewer, setChatMsgs }) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [supported, setSupported] = useState(true);
  const recognitionRef = useRef(null);

  useEffect(() => {
    const last = chatMsgs[chatMsgs.length - 1];
    if (!last || last.role !== 'interviewer') return;

    const utt = new window.SpeechSynthesisUtterance(last.text);
    utt.rate = 0.95;
    utt.pitch = 1;

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utt);
  }, [chatMsgs]);

  useEffect(() => {
    return () => {
      window.speechSynthesis.cancel();
      recognitionRef.current?.stop();
    };
  }, []);

  const startListening = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setSupported(false);
      return;
    }

    window.speechSynthesis.cancel();

    const recognition = new SR();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    let currentTranscript = '';

    recognition.onresult = (e) => {
      currentTranscript = Array.from(e.results)
        .map(r => r[0].transcript)
        .join('');
      setTranscript(currentTranscript);
    };

    recognition.onend = () => {
      setListening(false);

      if (currentTranscript.trim()) {
        const msg = currentTranscript.trim();
        setTranscript('');
        setChatMsgs(p => [...p, { role:'candidate', text:msg }]);
        askInterviewer(msg);
      }
    };

    recognition.onerror = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', background:'#0b0f1a' }}>
      <div style={{ padding:'14px 24px', borderBottom:'1px solid #273148', background:'#121828', flexShrink:0 }}>
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          <span style={{ background:'#ec489922', border:'1px solid #ec489944', borderRadius:12, padding:'2px 10px', color:'#ec4899', fontSize:10, fontWeight:700 }}>
            VOICE INTERVIEW
          </span>
          <span style={{ color:'#a3acc2', fontSize:11 }}>
            Speak your answers. The AI listens and responds aloud.
          </span>
          {!supported && (
            <span style={{ color:'#ff6b6b', fontSize:11 }}>
              Not supported. Use Chrome.
            </span>
          )}
        </div>
      </div>

      <div style={{ flex:1, overflowY:'auto', padding:'16px 24px', display:'flex', flexDirection:'column', gap:10 }}>
        {chatMsgs.length === 0 && !chatLoading && (
          <div style={{ color:'#a3acc2', fontSize:13, textAlign:'center', padding:40 }}>
            Press the mic button below to start speaking.
            <br />
            <span style={{ fontSize:11, color:'#273148' }}>
              The AI will ask questions and read them aloud.
            </span>
          </div>
        )}

        {chatMsgs.map((m, i) => (
          <div
            key={i}
            style={{
              alignSelf:m.role === 'candidate' ? 'flex-end' : 'flex-start',
              maxWidth:'75%',
              background:m.role === 'candidate' ? '#ec489911' : '#273148',
              border:`1px solid ${m.role === 'candidate' ? '#ec489944' : '#273148'}`,
              borderRadius:m.role === 'candidate' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
              padding:'10px 14px',
              color:m.role === 'candidate' ? '#fbcfe8' : '#c9d1e2',
              fontSize:13,
              lineHeight:1.7,
            }}
          >
            {m.role === 'interviewer' && (
              <div style={{ color:'#ec4899', fontSize:10, fontWeight:700, marginBottom:4 }}>
                AI RECRUITER
              </div>
            )}
            {m.text}
          </div>
        ))}

        {chatLoading && (
          <div style={{ color:'#a3acc2', fontSize:12 }}>
            AI is responding...
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {transcript && (
        <div style={{ padding:'8px 24px', background:'#ec489908', borderTop:'1px solid #ec489922' }}>
          <span style={{ color:'#ec4899', fontSize:11 }}>
            🎤 "{transcript}"
          </span>
        </div>
      )}

      <div style={{
        padding:'20px 24px',
        borderTop:'1px solid #273148',
        background:'#121828',
        display:'flex',
        alignItems:'center',
        justifyContent:'center',
        gap:16,
        flexShrink:0,
      }}>
        <motion.button
          whileHover={{ scale:1.05 }}
          whileTap={{ scale:0.95 }}
          onClick={listening ? stopListening : startListening}
          disabled={chatLoading || !supported}
          style={{
            width:72,
            height:72,
            borderRadius:'50%',
            background:listening ? '#ff6b6b' : '#ec4899',
            border:listening ? '3px solid #ff8080' : '3px solid #ec489966',
            cursor:'pointer',
            fontSize:28,
            display:'flex',
            alignItems:'center',
            justifyContent:'center',
            boxShadow:listening ? '0 0 30px #ff6b6b66' : '0 0 20px #ec489944',
            opacity:chatLoading || !supported ? 0.4 : 1,
          }}
        >
          {listening ? '⏹' : '🎤'}
        </motion.button>

        <div style={{ color:'#a3acc2', fontSize:12 }}>
          {chatLoading ? 'AI is responding...' : listening ? 'Listening, tap to stop' : 'Tap to speak'}
        </div>
      </div>
    </div>
  );
}
function CompanySelector({ onStart, error }) {
  const [selected, setSelected] = useState('general');
  const [starting, setStarting] = useState(false);
  const [topics, setTopics] = useState([]);
  const [interviewType, setInterviewType] = useState('coding');
  const [jdText, setJdText] = useState('');
  const [jdFile, setJdFile] = useState(null);
  const [jdLoading, setJdLoading] = useState(false);
  const [realWorld, setRealWorld] = useState(false);
  const [aiAssistEnabled, setAiAssistEnabled] = useState(false);

  const config = CONFIGS[selected] || CONFIGS.general;

  const TYPES = [
    { id:'recruiter-call', icon:'📞', label:'Recruiter Call', desc:'15-20 min screen', tier:'First' },
    { id:'management-round', icon:'🎯', label:'Management Round', desc:'Team fit + growth', tier:'Late' },
    { id:'coding', icon:'💻', label:'Coding', desc:'DSA + live editor', tier:'Core' },
    { id:'system-design', icon:'🏗️', label:'System Design', desc:'Architecture round', tier:'Senior' },
    { id:'behavioral', icon:'🎙️', label:'Behavioral', desc:'STAR + HR pressure', tier:'HR' },
    { id:'technical-screening', icon:'📋', label:'Tech Screen', desc:'CS + resume scan', tier:'Fast' },
    { id:'frontend', icon:'🖥️', label:'Frontend', desc:'React + UI systems', tier:'UI' },
    { id:'ai-fluency', icon:'🤖', label:'AI Fluency', desc:'AI workflow skill', tier:'Future' },
    { id:'personalized', icon:'📄', label:'Personalized', desc:'JD-based questions', tier:'Custom' },
    { id:'voice', icon:'🎤', label:'Voice', desc:'Speak with AI', tier:'Live' },
    { id:'autonomous', icon:'🧠', label:'Autonomous AI', desc:'Adaptive full report', tier:'Elite' },
    { id:'ai-native', icon:'⚡', label:'AI-Native', desc:'Agent + multi-file', tier:'Elite' },
    { id:'db-debug', icon:'🗄️', label:'DB Debug', desc:'SQL + schema issues', tier:'Backend' },
    { id:'api-integration', icon:'🔌', label:'API Design', desc:'REST + auth + scale', tier:'Backend' },
    { id:'cloud-arch', icon:'☁️', label:'Cloud Arch', desc:'AWS/GCP/K8s', tier:'Cloud' },
    { id:'distributed-systems', icon:'🌐', label:'Distributed Sys', desc:'CAP + sharding', tier:'Staff' },
  ];


  const activeColor = '#a78bfa';
  const selectedType = TYPES.find(t => t.id === interviewType) || TYPES[0];

  const toggleTopic = (t) => {
    setTopics(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);
  };

  const startInterview = async () => {
    setStarting(true);

    const companyToSend = [
      'recruiter-call',
      'management-round',
      'technical-screening',
      'ai-fluency',
      'frontend',
      'personalized',
      'voice',
      'autonomous',
      'ai-native',
      'db-debug',
      'api-integration',
      'cloud-arch',
      'distributed-systems',
    ].includes(interviewType) ? interviewType : selected;

    await onStart(
      companyToSend,
      topics,
      interviewType,
      jdText,
      realWorld,
      aiAssistEnabled
    );

    setStarting(false);
  };

  const disabledStart = starting || (interviewType === 'personalized' && jdText.length < 50);

  return (
    <div className="mi-page" style={{ '--accent': activeColor }}>
      <style>{`
        .mi-page {
          min-height: 100vh;
          background:
            radial-gradient(circle at 20% 10%, color-mix(in srgb, var(--accent) 25%, transparent), transparent 28%),
            radial-gradient(circle at 80% 0%, rgba(56,189,248,.16), transparent 32%),
            radial-gradient(circle at 50% 90%, rgba(168,85,247,.18), transparent 35%),
            linear-gradient(180deg, #050611 0%, #070816 45%, #03040a 100%);
          color: #eef2ff;
          font-family: var(--font-ui);
          padding: 28px;
          overflow: hidden;
          position: relative;
        }

        .mi-page:before {
          content: "";
          position: fixed;
          inset: 0;
          background-image:
            linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px);
          background-size: 46px 46px;
          mask-image: radial-gradient(circle at center, black, transparent 78%);
          pointer-events: none;
        }

        .mi-shell {
          max-width: 1180px;
          margin: 0 auto;
          position: relative;
          z-index: 1;
        }

        .mi-hero {
          display: grid;
          grid-template-columns: 1.1fr .9fr;
          gap: 18px;
          margin-bottom: 18px;
        }

        .mi-glass {
          background: linear-gradient(180deg, rgba(15,23,42,.78), rgba(2,6,23,.72));
          border: 1px solid rgba(148,163,184,.16);
          box-shadow: 0 24px 80px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.06);
          backdrop-filter: blur(22px);
          border-radius: 28px;
        }

        .mi-command {
          padding: 28px;
          min-height: 260px;
          position: relative;
          overflow: hidden;
        }

        .mi-command:after {
          content: "";
          position: absolute;
          width: 280px;
          height: 280px;
          right: -90px;
          top: -90px;
          background: var(--accent);
          filter: blur(85px);
          opacity: .24;
          border-radius: 999px;
        }

        .mi-badge {
          display: inline-flex;
          gap: 8px;
          align-items: center;
          padding: 7px 11px;
          border-radius: 999px;
          background: color-mix(in srgb, var(--accent) 16%, transparent);
          border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
          color: color-mix(in srgb, var(--accent) 82%, white);
          font-size: 11px;
          font-weight: 900;
          letter-spacing: .08em;
          text-transform: uppercase;
        }

        .mi-title {
          font-size: clamp(36px, 7vw, 76px);
          line-height: .9;
          letter-spacing: -0.08em;
          margin: 24px 0 14px;
          font-weight: 1000;
        }

        .mi-title span {
          background: linear-gradient(135deg, #fff, color-mix(in srgb, var(--accent) 70%, white));
          -webkit-background-clip: text;
          color: transparent;
        }

        .mi-sub {
          color: #a3acc2;
          max-width: 620px;
          font-size: 14px;
          line-height: 1.7;
          margin: 0;
        }

        .mi-stats {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 10px;
          margin-top: 22px;
        }

        .mi-stat {
          padding: 13px;
          border-radius: 18px;
          background: rgba(15,23,42,.72);
          border: 1px solid rgba(148,163,184,.14);
        }

        .mi-stat b {
          display: block;
          font-size: 18px;
          color: #fff;
        }

        .mi-stat small {
          color: #a3acc2;
          font-size: 10px;
          text-transform: uppercase;
          letter-spacing: .08em;
        }

        .mi-holo {
          padding: 22px;
          position: relative;
          overflow: hidden;
        }

        .mi-orb {
          height: 180px;
          border-radius: 999px;
          background:
            radial-gradient(circle at 35% 30%, white, color-mix(in srgb, var(--accent) 65%, white) 10%, var(--accent) 38%, transparent 68%);
          filter: drop-shadow(0 0 45px color-mix(in srgb, var(--accent) 55%, transparent));
          opacity: .92;
          animation: floatOrb 4s ease-in-out infinite;
        }

        @keyframes floatOrb {
          0%,100% { transform: translateY(0) scale(1); }
          50% { transform: translateY(-10px) scale(1.04); }
        }

        .mi-panel-title {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin: 22px 0 12px;
        }

        .mi-panel-title h2 {
          margin: 0;
          font-size: 15px;
          letter-spacing: .12em;
          text-transform: uppercase;
          color: #cbd5e1;
        }

        .mi-panel-title span {
          color: var(--accent);
          font-size: 11px;
          font-weight: 900;
        }

        .mi-type-grid {
          display: grid;
          grid-template-columns: repeat(7, 1fr);
          gap: 10px;
        }

        .mi-type-card, .mi-company-card, .mi-toggle, .mi-chip {
          transition: .22s ease;
        }

        .mi-type-card {
          min-height: 112px;
          border-radius: 22px;
          padding: 14px;
          background: rgba(15,23,42,.7);
          border: 1px solid rgba(148,163,184,.13);
          color: #a3acc2;
          cursor: pointer;
          text-align: left;
          position: relative;
          overflow: hidden;
        }

        .mi-type-card.active {
          color: #fff;
          border-color: color-mix(in srgb, var(--accent) 58%, transparent);
          background:
            linear-gradient(180deg, color-mix(in srgb, var(--accent) 20%, transparent), rgba(15,23,42,.74));
          box-shadow: 0 0 42px color-mix(in srgb, var(--accent) 22%, transparent);
          transform: translateY(-3px);
        }

        .mi-type-card:hover, .mi-company-card:hover, .mi-toggle:hover {
          transform: translateY(-3px);
          border-color: color-mix(in srgb, var(--accent) 42%, transparent);
        }

        .mi-type-icon {
          font-size: 22px;
          margin-bottom: 10px;
        }

        .mi-type-label {
          font-size: 12px;
          font-weight: 950;
          margin-bottom: 4px;
        }

        .mi-type-desc {
          font-size: 10px;
          color: #a3acc2;
          line-height: 1.4;
        }

        .mi-tier {
          position: absolute;
          top: 10px;
          right: 10px;
          font-size: 8px;
          font-weight: 900;
          color: var(--accent);
          background: color-mix(in srgb, var(--accent) 14%, transparent);
          border: 1px solid color-mix(in srgb, var(--accent) 28%, transparent);
          padding: 3px 6px;
          border-radius: 999px;
        }

        .mi-company-grid {
          display: grid;
          grid-template-columns: repeat(6, 1fr);
          gap: 12px;
        }

        .mi-company-card {
          border: 1px solid rgba(148,163,184,.14);
          background: rgba(15,23,42,.72);
          color: #e2e8f0;
          border-radius: 24px;
          padding: 18px 12px;
          cursor: pointer;
          position: relative;
          overflow: hidden;
        }

        .mi-company-card.active {
          border-color: var(--company);
          box-shadow: 0 0 36px color-mix(in srgb, var(--company) 26%, transparent);
          background: linear-gradient(180deg, color-mix(in srgb, var(--company) 18%, transparent), rgba(15,23,42,.8));
        }

        .mi-company-logo {
          font-size: 30px;
          margin-bottom: 10px;
        }

        .mi-company-name {
          font-size: 13px;
          font-weight: 950;
        }

        .mi-company-time {
          font-size: 10px;
          color: #a3acc2;
          margin-top: 3px;
        }

        .mi-layout {
          display: grid;
          grid-template-columns: 1.4fr .75fr;
          gap: 18px;
          margin-top: 18px;
        }

        .mi-card {
          padding: 20px;
        }

        .mi-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .mi-chip {
          border: 1px solid rgba(148,163,184,.14);
          background: rgba(15,23,42,.72);
          color: #a3acc2;
          border-radius: 999px;
          padding: 8px 12px;
          font-size: 11px;
          font-weight: 800;
          cursor: pointer;
        }

        .mi-chip.active {
          background: color-mix(in srgb, var(--accent) 16%, transparent);
          border-color: color-mix(in srgb, var(--accent) 48%, transparent);
          color: #fff;
          box-shadow: 0 0 22px color-mix(in srgb, var(--accent) 18%, transparent);
        }

        .mi-toggle {
          width: 100%;
          border: 1px solid rgba(148,163,184,.14);
          background: rgba(15,23,42,.72);
          color: #e2e8f0;
          border-radius: 22px;
          padding: 16px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          cursor: pointer;
          margin-bottom: 12px;
          text-align: left;
        }

        .mi-switch {
          width: 46px;
          height: 26px;
          background: #1e293b;
          border-radius: 999px;
          position: relative;
          flex-shrink: 0;
        }

        .mi-switch.on {
          background: var(--accent);
          box-shadow: 0 0 25px color-mix(in srgb, var(--accent) 36%, transparent);
        }

        .mi-switch i {
          position: absolute;
          width: 20px;
          height: 20px;
          background: white;
          border-radius: 999px;
          top: 3px;
          left: 3px;
          transition: .22s ease;
        }

        .mi-switch.on i {
          left: 23px;
        }

        .mi-feature-box {
          border: 1px solid color-mix(in srgb, var(--accent) 32%, transparent);
          background: color-mix(in srgb, var(--accent) 9%, transparent);
          border-radius: 24px;
          padding: 18px;
          margin-bottom: 14px;
        }

        .mi-feature-box h3 {
          margin: 0 0 8px;
          color: color-mix(in srgb, var(--accent) 82%, white);
          font-size: 17px;
        }

        .mi-feature-box p {
          margin: 0;
          color: #a3acc2;
          font-size: 12px;
          line-height: 1.7;
        }

        .mi-textarea {
          width: 100%;
          min-height: 160px;
          resize: vertical;
          box-sizing: border-box;
          border-radius: 18px;
          padding: 14px;
          background: rgba(2,6,23,.8);
          color: #e2e8f0;
          border: 1px solid rgba(148,163,184,.18);
          outline: none;
          font-size: 12px;
          line-height: 1.7;
        }

        .mi-start {
          width: 100%;
          border: none;
          border-radius: 24px;
          padding: 18px;
          cursor: pointer;
          color: white;
          font-size: 16px;
          font-weight: 1000;
          background: linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent) 55%, #ffffff));
          box-shadow: 0 0 42px color-mix(in srgb, var(--accent) 36%, transparent);
          margin-top: 14px;
        }

        .mi-start:disabled {
          opacity: .45;
          cursor: not-allowed;
          box-shadow: none;
        }

        .mi-error {
          color: #fecaca;
          background: rgba(239,68,68,.12);
          border: 1px solid rgba(239,68,68,.35);
          padding: 12px 14px;
          border-radius: 18px;
          font-size: 12px;
          margin-top: 12px;
        }

        @media (max-width: 980px) {
          .mi-hero, .mi-layout { grid-template-columns: 1fr; }
          .mi-type-grid { grid-template-columns: repeat(2, 1fr); }
          .mi-company-grid { grid-template-columns: repeat(2, 1fr); }
          .mi-page { padding: 16px; }
        }
      `}</style>

      <div className="mi-shell">
        <div className="mi-hero">
          <motion.div
            className="mi-glass mi-command"
            initial={{ opacity:0, y:22 }}
            animate={{ opacity:1, y:0 }}
          >
            <div className="mi-badge">AI Interview Chamber</div>
            <h1 className="mi-title">
              Crack the <span>{selectedType.label}</span> round.
            </h1>
            <p className="mi-sub">
              A cinematic mock interview room with company-specific pressure, AI observation,
              real-world mode, tracked AI assistance, voice rounds, and hiring-report style feedback.
            </p>

            <div className="mi-stats">
              <div className="mi-stat">
                <b>{selectedType.icon} {selectedType.tier}</b>
                <small>Interview mode</small>
              </div>
              <div className="mi-stat">
                <b>{interviewType === 'coding' ? config.duration : interviewType === 'recruiter-call' ? 18 : interviewType.includes('cloud') || interviewType.includes('distributed') ? 60 : 45} min</b>
                <small>Pressure timer</small>
              </div>
              <div className="mi-stat">
                <b>{aiAssistEnabled ? 'Tracked' : 'Clean'}</b>
                <small>AI usage</small>
              </div>
            </div>
          </motion.div>

          <motion.div
            className="mi-glass mi-holo"
            initial={{ opacity:0, y:22 }}
            animate={{ opacity:1, y:0 }}
            transition={{ delay:.08 }}
          >
            <div className="mi-badge">LIVE SIMULATION</div>
            <div className="mi-orb" />
            <div className="mi-feature-box" style={{ marginBottom:0 }}>
              <h3>{selectedType.icon} {selectedType.label} Round</h3>
              <p>{selectedType.desc}. Current theme is powered by {interviewType === 'coding' ? config.company : selectedType.label} mode.</p>
            </div>
          </motion.div>
        </div>

        <div className="mi-panel-title">
          <h2>Choose Interview Arena</h2>
          <span>{TYPES.length} modes unlocked</span>
        </div>

        <div className="mi-type-grid">
          {TYPES.map(t => (
            <button
              key={t.id}
              className={`mi-type-card ${interviewType === t.id ? 'active' : ''}`}
              onClick={() => setInterviewType(t.id)}
            >
              <span className="mi-tier">{t.tier}</span>
              <div className="mi-type-icon">{t.icon}</div>
              <div className="mi-type-label">{t.label}</div>
              <div className="mi-type-desc">{t.desc}</div>
            </button>
          ))}
        </div>

        {interviewType === 'coding' && (
          <>
            <div className="mi-panel-title">
              <h2>Select Company Battle</h2>
              <span>{config.company} selected</span>
            </div>

            <div className="mi-company-grid">
              {Object.entries(CONFIGS).map(([key, c]) => (
                <button
                  key={key}
                  className={`mi-company-card ${selected === key ? 'active' : ''}`}
                  style={{ '--company': c.color }}
                  onClick={() => setSelected(key)}
                >
                  <div className="mi-company-logo">{c.logo}</div>
                  <div className="mi-company-name" style={{ color:selected === key ? c.color : '#e2e8f0' }}>
                    {c.company}
                  </div>
                  <div className="mi-company-time">{c.duration} min • {key === 'microsoft' ? 3 : 2} problems</div>
                </button>
              ))}
            </div>
          </>
        )}

        <div className="mi-layout">
          <div className="mi-glass mi-card">
            {interviewType === 'coding' && (
              <>
                <div className="mi-panel-title" style={{ marginTop:0 }}>
                  <h2>Focus Topics</h2>
                  <span>{topics.length || 'Optional'}</span>
                </div>

                <div className="mi-chips">
                  {TOPICS.map(t => (
                    <button
                      key={t}
                      className={`mi-chip ${topics.includes(t) ? 'active' : ''}`}
                      onClick={() => toggleTopic(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </>
            )}

            {interviewType === 'personalized' && (
              <>
                <div className="mi-feature-box">
                  <h3>JD Scanner Mode</h3>
                  <p>Paste a job description. The AI will turn it into a role-specific interview with targeted questions.</p>
                </div>

                <textarea
                  className="mi-textarea"
                  value={jdText}
                  onChange={e => setJdText(e.target.value)}
                  placeholder="Paste full job description here..."
                />

                <label className="mi-toggle" style={{ marginTop:12 }}>
                  <input
                    type="file"
                    accept=".pdf,.txt,.doc,.docx"
                    style={{ display:'none' }}
                    onChange={async (e) => {
                      const file = e.target.files[0];
                      if (!file) return;
                      setJdFile(file);
                      setJdLoading(true);
                      try {
                        if (file.type === 'text/plain') {
                          const text = await file.text();
                          setJdText(text);
                        } else {
                          setJdText(`[File: ${file.name}] Please paste the JD text here for best results.`);
                        }
                      } finally {
                        setJdLoading(false);
                      }
                    }}
                  />
                  <div>
                    <b>{jdLoading ? 'Reading file...' : jdFile ? `✓ ${jdFile.name}` : 'Upload JD file'}</b>
                    <div style={{ color:'#a3acc2', fontSize:11, marginTop:3 }}>
                      TXT works directly. PDF/DOC should also be pasted.
                    </div>
                  </div>
                </label>
              </>
            )}

            {interviewType !== 'coding' && interviewType !== 'personalized' && (
              <div className="mi-feature-box">
                <h3>{selectedType.icon} {selectedType.label} Interview</h3>
                <p>
                  This mode creates a focused {selectedType.label.toLowerCase()} simulation with adaptive AI probing,
                  timed pressure, live notes, and a final hiring-style performance report.
                </p>
              </div>
            )}

            <div className="mi-panel-title">
              <h2>Interview Boosters</h2>
              <span>Optional</span>
            </div>

            {interviewType === 'coding' && (
              <button className="mi-toggle" onClick={() => setRealWorld(r => !r)}>
                <div>
                  <b>Real-World Mode</b>
                  <div style={{ color:'#a3acc2', fontSize:11, marginTop:3 }}>
                    Fresh company-style problems generated on demand.
                  </div>
                </div>
                <div className={`mi-switch ${realWorld ? 'on' : ''}`}><i /></div>
              </button>
            )}

            <button className="mi-toggle" onClick={() => setAiAssistEnabled(a => !a)}>
              <div>
                <b>AI-Assisted IDE</b>
                <div style={{ color:'#a3acc2', fontSize:11, marginTop:3 }}>
                  AI usage gets tracked in the final report.
                </div>
              </div>
              <div className={`mi-switch ${aiAssistEnabled ? 'on' : ''}`}><i /></div>
            </button>

            {error && <div className="mi-error">{error}</div>}

            <button
              className="mi-start"
              disabled={disabledStart}
              onClick={startInterview}
            >
              {starting
                ? '⏳ Building interview room...'
                : interviewType === 'personalized' && jdText.length < 50
                  ? 'Paste job description first'
                  : `Start ${selectedType.label} Interview`}
            </button>
          </div>

          <div className="mi-glass mi-card">
            <div className="mi-panel-title" style={{ marginTop:0 }}>
              <h2>Session Preview</h2>
              <span>AI Ready</span>
            </div>

            {[
              ['Mode', `${selectedType.icon} ${selectedType.label}`],
              ['Company', interviewType === 'coding' ? config.company : 'Adaptive'],
              ['Timer', interviewType === 'coding' ? `${config.duration} min` : 'Adaptive'],
              ['Problems', interviewType === 'coding' ? `${selected === 'microsoft' ? 3 : 2}` : 'AI-generated'],
              ['Topics', topics.length ? topics.join(', ') : 'Mixed'],
              ['AI IDE', aiAssistEnabled ? 'Enabled + tracked' : 'Disabled'],
              ['Real World', realWorld ? 'Enabled' : 'Disabled'],
            ].map(([k, v]) => (
              <div
                key={k}
                style={{
                  display:'flex',
                  justifyContent:'space-between',
                  gap:14,
                  padding:'13px 0',
                  borderBottom:'1px solid rgba(148,163,184,.11)',
                  fontSize:12,
                }}
              >
                <span style={{ color:'#a3acc2', fontWeight:800 }}>{k}</span>
                <span style={{ color:'#e2e8f0', fontWeight:900, textAlign:'right' }}>{v}</span>
              </div>
            ))}
            <div className="mi-feature-box" style={{ marginTop:18, marginBottom:0 }}>
             <h3>Interview Protocol</h3>
              <p>
              Your session will track timer, answers, AI usage, problem progress,
              and final hiring-readiness score.
            </p>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
// ── Interview Result Screen ───────────────────────────────────────────────────
// ── Motivation Card: specific next-attempt encouragement, not generic praise ──
function MotivationCard({ breakdown = [], pct, displayColor }) {
  const weakest = [...breakdown].sort((a, b) => ((a.score || 0) - (b.score || 0)) || ((a.wordsSaid || 0) - (b.wordsSaid || 0)))[0];

  let headline;
  let subtext;

  if (pct >= 80) {
    headline = 'Strong performance. Ready to raise the bar.';
    subtext = weakest
      ? `Even here, "${weakest.title}" had room to tighten up, take a harder version of that pattern next.`
      : 'Try the same company at a higher difficulty next time.';
  } else if (weakest) {
    headline = /[.?!]$/.test(weakest.title) ? `Next time, start with this one: "${weakest.title}"` : `Next time, focus on ${weakest.title}.`;
    subtext = !weakest.testsTotal ? 'Go back over that one while it is fresh. One more focused attempt there will help most.' : `That's where the gap showed up most today, ${weakest.testsPassed}/${weakest.testsTotal} tests passed. One more focused attempt there will move the needle more than anything else.`;
  } else {
    headline = 'Every attempt sharpens the next one.';
    subtext = 'Come back and try again when ready, the goal is progress, not a perfect first pass.';
  }

  return (
    <div style={{
      background: `${displayColor}0c`, border: `1px solid ${displayColor}33`, borderRadius: 14,
      padding: '16px 20px', marginBottom: 16,
    }}>
      <div style={{ color: displayColor, fontSize: 13, fontWeight: 800, marginBottom: 6 }}>
        {headline}
      </div>
      <div style={{ color: '#a3acc2', fontSize: 12, lineHeight: 1.6 }}>
        {subtext}
      </div>
    </div>
  );
}

function InterviewResult({ result, company, onRedo, onHome }) {
  const config     = CONFIGS[company] || CONFIGS.general;
  const [followUpOpen,    setFollowUpOpen]    = useState(false);
  const [followUpMsgs,    setFollowUpMsgs]    = useState([]);
  const [followUpInput,   setFollowUpInput]   = useState('');
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const followUpEndRef = useRef(null);

  const sendFollowUp = async () => {
    if (!followUpInput.trim() || followUpLoading || !result.sessionId) return;
    const msg = followUpInput.trim();
    setFollowUpMsgs(prev => [...prev, { role:'user', text:msg }]);
    setFollowUpInput('');
    setFollowUpLoading(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await axios.post(`${API_BASE}/mock-interview/${result.sessionId}/followup`, {
        userId: result.userId, message: msg, conversation: followUpMsgs,
      }, { headers: authHeaders });
      if (res.data.reply) setFollowUpMsgs(prev => [...prev, { role:'coach', text:res.data.reply }]);
    } catch (e) { console.error('Follow-up error:', e); }
    finally { setFollowUpLoading(false); }
  };

  useEffect(() => { followUpEndRef.current?.scrollIntoView({ behavior:'smooth' }); }, [followUpMsgs]);

  const notScored  = result.scoredBy === 'none'; // code without tests, and the AI review did not arrive
  const grade      = notScored ? '?' : result.pct >= 80 ? 'A' : result.pct >= 60 ? 'B' : result.pct >= 40 ? 'C' : 'D';
  const gradeColor = notScored ? '#a3acc2' : result.pct >= 80 ? '#3ddc97' : result.pct >= 60 ? '#f2c14e' : result.pct >= 40 ? '#35c4e6' : '#ff6b6b';
  const breakdown  = result.problemBreakdown || [];
  const diffColors = { Easy:'#3ddc97', Medium:'#f2c14e', Hard:'#ff6b6b' };
  const talkRound  = !!result.talkRound;
  const statusIcon  = { answered:'✓', solved:'✓', attempted:'✗', skipped:'⊘', submitted:'●' };
  const statusColor = { answered:'#3ddc97', solved:'#3ddc97', attempted:'#ff6b6b', skipped:'#a3acc2', submitted:'#a78bfa' };
  const displayColor = '#a78bfa';

  return (
    <div style={{ minHeight:'100vh', background:'#0b0f1a', display:'flex', alignItems:'flex-start', justifyContent:'center', padding:'40px 16px', fontFamily:'var(--font-ui)', overflowY:'auto' }}>
      <motion.div initial={{ opacity:0, scale:0.9 }} animate={{ opacity:1, scale:1 }}
        style={{ background:'#121828', border:`1px solid ${displayColor}44`, borderRadius:20, padding:'40px', maxWidth:700, width:'100%', boxShadow:`0 0 40px ${displayColor}22` }}
      >
        <div style={{ textAlign:'center', marginBottom:28 }}>
          <div style={{ fontSize:56, marginBottom:8 }}>{config.logo}</div>
          <h2 style={{ margin:'0 0 4px', color:'#eef1f8', fontSize:24, fontWeight:900 }}>{interviewTitle(result.interviewType, company)} Complete</h2>
          <p style={{ color:'#a3acc2', margin:0, fontSize:14 }}>Here's how you performed</p>
          {result.xpAwarded > 0 && <p style={{ color:'#3ddc97', margin:'8px 0 0', fontSize:16, fontWeight:800 }}>+{result.xpAwarded} XP earned</p>}
        </div>

        <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:24, marginBottom:28, flexWrap:'wrap' }}>
          <motion.div initial={{ scale:0 }} animate={{ scale:1 }} transition={{ type:'spring', stiffness:150, delay:0.2 }}
            style={{ width:90, height:90, borderRadius:'50%', background:gradeColor+'22', border:`3px solid ${gradeColor}`, display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column' }}
          >
            <span style={{ color:gradeColor, fontSize:36, fontWeight:900, lineHeight:1 }}>{grade}</span>
            <span style={{ color:gradeColor, fontSize:11, fontWeight:700 }}>{notScored ? 'Not scored' : `${result.pct}%`}</span>
          </motion.div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:8 }}>
            {[
              { label:talkRound ? 'Answered' : 'Solved', value:`${talkRound ? result.answeredCount || 0 : result.solvedCount}/${result.totalProbs||breakdown.length||1}`, color:'#3ddc97' },
              { label:'Score',  value:notScored ? 'None' : result.scoredBy === 'ai' ? `AI: ${result.pct}` : `${result.totalScore}/${result.maxScore}`,       color:'#a78bfa' },
              { label:'Grade',  value:grade,                                           color:gradeColor },
            ].map(s => (
              <div key={s.label} style={{ background:'#0b0f1a', border:'1px solid #273148', borderRadius:10, padding:'10px 14px', textAlign:'center' }}>
                <div style={{ color:s.color, fontSize:18, fontWeight:900 }}>{s.value}</div>
                <div style={{ color:'#a3acc2', fontSize:9, marginTop:2 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {breakdown.length > 0 && (
          <div style={{ marginBottom:24 }}>
            <div style={{ color:displayColor, fontSize:11, fontWeight:700, textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:12 }}>{talkRound ? 'Question Breakdown' : 'Problem Breakdown'}</div>
            <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
              {breakdown.map((p, i) => (
                <motion.div key={p.id} initial={{ opacity:0, x:-10 }} animate={{ opacity:1, x:0 }} transition={{ delay:0.1*i }}
                  style={{ background:p.status==='solved'?'#3ddc9708':p.status==='attempted'?'#ff6b6b08':'#121828', border:`1px solid ${statusColor[p.status]}33`, borderRadius:12, padding:'14px 16px' }}
                >
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:12, marginBottom:8 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                      <span style={{ color:statusColor[p.status], fontSize:16, fontWeight:900 }}>{statusIcon[p.status]}</span>
                      <span style={{ color:'#eef1f8', fontSize:13, fontWeight:700 }}>{p.title}</span>
                      {!talkRound && <span style={{ background:(diffColors[p.difficulty]||'#888')+'22', border:`1px solid ${(diffColors[p.difficulty]||'#888')}44`, color:diffColors[p.difficulty]||'#a3acc2', borderRadius:12, padding:'1px 8px', fontSize:10, fontWeight:700 }}>{p.difficulty}</span>}
                    </div>
                    <span style={{ color:statusColor[p.status], fontSize:11, fontWeight:700, textTransform:'uppercase' }}>{p.status}</span>
                  </div>
                  {talkRound ? (
                    <div style={{ color:'#a3acc2', fontSize:12 }}>{p.status === 'answered' ? `Your answers: ${p.wordsSaid} words.` : 'No answer given.'}</div>
                  ) : <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:6 }}>
                    {[
                      { label:'Attempts', value:p.attempts,                        icon:'🔄' },
                      { label:'Tests',    value:`${p.testsPassed}/${p.testsTotal}`, icon:'🧪' },
                      { label:'Time',     value:`${p.timeSpentMin}m`,               icon:'⏱' },
                      { label:'Points',   value:p.score,                            icon:'⭐' },
                    ].map(s => (
                      <div key={s.label} style={{ background:'#0b0f1a', borderRadius:6, padding:'6px 8px', textAlign:'center' }}>
                        <div style={{ fontSize:12, color:'#eef1f8', fontWeight:700 }}>{s.icon} {s.value}</div>
                        <div style={{ color:'#a3acc2', fontSize:8, marginTop:1 }}>{s.label}</div>
                      </div>
                    ))}
                  </div>}
                  {(p.plagiarismFlag || p.tabSwitches > 3 || p.pasteCount > 2) && (
                    <div style={{ marginTop:8, display:'flex', gap:8, flexWrap:'wrap' }}>
                      {p.tabSwitches > 3 && <span style={{ background:'#f2c14e22', border:'1px solid #f2c14e44', borderRadius:6, padding:'2px 8px', color:'#f2c14e', fontSize:10, fontWeight:600 }}>{p.tabSwitches} tab switches</span>}
                      {p.pasteCount > 2 && <span style={{ background:'#f2c14e22', border:'1px solid #f2c14e44', borderRadius:6, padding:'2px 8px', color:'#f2c14e', fontSize:10, fontWeight:600 }}>{p.pasteCount} paste events</span>}
                      {p.plagiarismFlag && <span style={{ background:'#ff6b6b22', border:'1px solid #ff6b6b44', borderRadius:6, padding:'2px 8px', color:'#ff6b6b', fontSize:10, fontWeight:600 }}>Code similarity flagged</span>}
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {result.feedback && (
          <div style={{ background:'#35c4e611', border:'1px solid #35c4e633', borderRadius:12, padding:'14px 16px', marginBottom:24 }}>
            <div style={{ color:'#35c4e6', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:8 }}>AI Feedback</div>
            <div style={{ color:'#c9d1e2', fontSize:12, lineHeight:1.7 }}>{result.feedback}</div>
          </div>
        )}

        {result.hiringReport && (
          <>
            <HiringReportPanel
              report={result.hiringReport}
              company={company}
              interviewType={result.interviewType}
              sessionId={result.sessionId}
            />
            <div style={{ marginBottom:24 }}>
              <button
                onClick={() => downloadHiringReportPDF({ report:result.hiringReport, company, interviewType:result.interviewType, result })}
                style={{ width:'100%', background:'linear-gradient(135deg, #4285f4, #4285f488)', border:'none', borderRadius:12, color:'#fff', cursor:'pointer', fontSize:13, fontWeight:700, padding:'12px 0', display:'flex', alignItems:'center', justifyContent:'center', gap:8 }}
              >
                <span>📄</span> Download Hiring Report PDF
              </button>
            </div>
          </>
        )}

        {result.aiUsageLog && result.aiUsageLog.length > 0 && (
          <div style={{ background:'#35c4e611', border:'1px solid #35c4e633', borderRadius:12, padding:'14px 16px', marginBottom:24 }}>
            <div style={{ color:'#35c4e6', fontSize:10, fontWeight:700, textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:10 }}>AI Usage Report</div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:8, marginBottom:12 }}>
              {[
                { label:'Total Requests', value:result.aiUsageLog.length,                                       color:'#35c4e6' },
                { label:'Accepted',       value:result.aiUsageLog.filter(l => l.accepted).length,               color:'#3ddc97' },
                { label:'Chat Questions', value:result.aiUsageLog.filter(l => l.type === 'chat').length,         color:'#a78bfa' },
              ].map(s => (
                <div key={s.label} style={{ background:'#0b0f1a', borderRadius:8, padding:'8px 10px', textAlign:'center' }}>
                  <div style={{ color:s.color, fontSize:16, fontWeight:900 }}>{s.value}</div>
                  <div style={{ color:'#a3acc2', fontSize:9, marginTop:2 }}>{s.label}</div>
                </div>
              ))}
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
              {result.aiUsageLog.slice(0, 5).map((entry, i) => (
                <div key={i} style={{ background:'#0b0f1a', borderRadius:8, padding:'8px 10px', display:'flex', alignItems:'flex-start', gap:8 }}>
                  <span style={{ fontSize:12, flexShrink:0 }}>{entry.type==='completion'?'⚡':'💬'}</span>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ color:'#a3acc2', fontSize:10, marginBottom:2 }}>{entry.type==='completion'?'Completion request':entry.prompt}</div>
                    <div style={{ color:'#a3acc2', fontSize:9 }}>{new Date(entry.timestamp).toLocaleTimeString()} {entry.accepted && <span style={{ color:'#3ddc97' }}>• Used</span>}</div>
                  </div>
                </div>
              ))}
              {result.aiUsageLog.length > 5 && <div style={{ color:'#a3acc2', fontSize:10, textAlign:'center' }}>+{result.aiUsageLog.length - 5} more interactions</div>}
            </div>
          </div>
        )}

        <IntegrityReport sessionId={result.sessionId} displayColor={displayColor} />
        <InterviewReplay sessionId={result.sessionId} displayColor={displayColor} />
                {/* Follow-up Chat */}
        <div style={{ marginBottom:24 }}>
          <button
            onClick={() => setFollowUpOpen(o => !o)}
            style={{
              width:'100%',
              background:followUpOpen ? `${displayColor}11` : '#0b0f1a',
              border:`1px solid ${followUpOpen ? displayColor + '44' : '#273148'}`,
              borderRadius:12,
              padding:'12px 16px',
              cursor:'pointer',
              display:'flex',
              alignItems:'center',
              justifyContent:'space-between',
              transition:'all 0.2s',
            }}
          >
            <div style={{ display:'flex', alignItems:'center', gap:10 }}>
              <span style={{ fontSize:18 }}>💬</span>
              <div style={{ textAlign:'left' }}>
                <div style={{ color:followUpOpen ? displayColor : '#eef1f8', fontSize:13, fontWeight:700 }}>
                  Follow-up Chat
                </div>
                <div style={{ color:'#a3acc2', fontSize:10, marginTop:1 }}>
                  Ask the AI coach about your feedback or weak areas
                </div>
              </div>
            </div>
            <span style={{ color:'#a3acc2', fontSize:12 }}>{followUpOpen ? '▲' : '▼'}</span>
          </button>

          {followUpOpen && (
            <div style={{
              border:`1px solid ${displayColor}33`,
              borderTop:'none',
              borderRadius:'0 0 12px 12px',
              background:'#0b0f1a',
              overflow:'hidden',
            }}>
              <div style={{
                maxHeight:320,
                overflowY:'auto',
                padding:'12px 14px',
                display:'flex',
                flexDirection:'column',
                gap:8,
              }}>
                {followUpMsgs.length === 0 && (
                  <div style={{ color:'#a3acc2', fontSize:12, textAlign:'center', padding:16 }}>
                    Ask anything about your performance: "Why did I fail test cases?", "What should I study?", "Walk me through the optimal solution"
                  </div>
                )}

                {followUpMsgs.map((m, i) => (
                  <div
                    key={i}
                    style={{
                      alignSelf:m.role === 'user' ? 'flex-end' : 'flex-start',
                      maxWidth:'85%',
                      background:m.role === 'user' ? `${displayColor}18` : '#273148',
                      border:`1px solid ${m.role === 'user' ? displayColor + '33' : '#273148'}`,
                      borderRadius:m.role === 'user' ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                      padding:'8px 12px',
                      color:m.role === 'user' ? '#eef1f8' : '#c9d1e2',
                      fontSize:12,
                      lineHeight:1.6,
                    }}
                  >
                    {m.role === 'coach' && (
                      <div style={{
                        color:displayColor,
                        fontSize:9,
                        fontWeight:700,
                        marginBottom:3,
                        textTransform:'uppercase',
                      }}>
                        AI Coach
                      </div>
                    )}
                    {m.text}
                  </div>
                ))}

                {followUpLoading && (
                  <div style={{ color:'#a3acc2', fontSize:12 }}>
                    Coach is thinking...
                  </div>
                )}

                <div ref={followUpEndRef} />
              </div>

              <div style={{ padding:'8px 12px', borderTop:'1px solid #273148', display:'flex', gap:6 }}>
                <input
                  value={followUpInput}
                  onChange={e => setFollowUpInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') sendFollowUp(); }}
                  placeholder="Ask about your feedback, weak areas, or solutions..."
                  style={{
                    flex:1,
                    background:'#121828',
                    border:'1px solid #273148',
                    borderRadius:8,
                    padding:'8px 12px',
                    color:'#eef1f8',
                    fontSize:12,
                    outline:'none',
                  }}
                />
                <button
                  onClick={sendFollowUp}
                  disabled={followUpLoading || !followUpInput.trim() || !result.sessionId}
                  style={{
                    background:displayColor,
                    border:'none',
                    borderRadius:8,
                    color:'#fff',
                    cursor:'pointer',
                    fontSize:12,
                    fontWeight:700,
                    padding:'8px 14px',
                    opacity:followUpLoading || !followUpInput.trim() ? 0.4 : 1,
                  }}
                >
                  Ask
                </button>
              </div>
            </div>
          )}
        </div>

        <MotivationCard breakdown={breakdown} pct={result.pct} displayColor={displayColor} />

        <div style={{ display:'flex', gap:10 }}>
          <button
            onClick={onRedo}
            style={{
              flex:1,
              background:'#273148',
              border:'1px solid #273148',
              borderRadius:10,
              color:'#a3acc2',
              cursor:'pointer',
              fontSize:13,
              fontWeight:600,
              padding:'10px 0',
            }}
          >
            Try Again
          </button>
          <button
            onClick={onHome}
            style={{
              flex:1,
              background:displayColor,
              border:'none',
              borderRadius:10,
              color:'#04141a',
              cursor:'pointer',
              fontSize:13,
              fontWeight:700,
              padding:'10px 0',
            }}
          >
            Back to World →
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// ── Main MockInterview ────────────────────────────────────────────────────────
export default function MockInterview({ user, userData, setUserData }) {
  const navigate = useNavigate();
  const [phase,      setPhase]      = useState('select');
  const [session,    setSession]    = useState(null);
  const [company,    setCompany]    = useState('general');
  const [probIdx,    setProbIdx]    = useState(0);
  const [remaining,  setRemaining]  = useState(0);
  const [solved,     setSolved]     = useState([]);
  const [result,     setResult]     = useState(null);
  const [startError, setStartError] = useState(null);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [pasteCount,  setPasteCount]  = useState(0);
  const timerRef = useRef(null);

  // Every question keeps its own conversation, so moving back and forth never loses an answer.
  const [chats,       setChats]       = useState({});
  const [loadingIds,  setLoadingIds]  = useState({});
  const [chatInput,   setChatInput]   = useState('');
  const [talkOpen,    setTalkOpen]    = useState(true); // interviewer panel next to the code editor
  const codeRef  = useRef({ code: '', language: '' });   // what is in the editor right now
  const draftRef = useRef(null);                         // an answer that was typed but not sent yet
  const chatEndRef = useRef(null);

  const currentProblem = session?.problems?.[probIdx];
  const chatMsgs    = chats[currentProblem?.id] || NO_MESSAGES;
  const chatLoading = !!loadingIds[currentProblem?.id];
  draftRef.current = chatInput.trim() && currentProblem ? { problemId: currentProblem.id, text: chatInput.trim().slice(0, 5000) } : null;

  const updateChat = useCallback((problemId, change) => {
    setChats(prev => ({ ...prev, [problemId]: change(prev[problemId] || []) }));
  }, []);

  // ── Integrity monitoring ────────────────────────────────────────────────────
  const videoRef      = useRef(null);
  const canvasRef     = useRef(null);
  const streamRef     = useRef(null);
  const keystrokesRef = useRef([]);
  const lastKeyRef    = useRef(null);
  const burstCountRef = useRef(0);
  const idleBurstRef  = useRef(0);
  const [webcamOn,    setWebcamOn]    = useState(false);
  const [observeOpen, setObserveOpen] = useState(false);

  const sendIntegrityEvent = useCallback(async (type, data) => {
    if (!session?.sessionId) return;
    try {
      const authHeaders = await getAuthHeaders();
      await axios.post(`${API_BASE}/mock-interview/${session.sessionId}/integrity-event`, { type, data }, { headers: authHeaders });
    } catch (e) {
      // non-blocking
    }
  }, [session?.sessionId]);
    useEffect(() => {
    if (!session?.sessionId || phase !== 'interview') return;

    const onVisibility = () => {
      if (document.hidden) {
        setTabSwitches(t => t + 1);
        sendIntegrityEvent('screen_blur', { duration: 0 });
      }
    };

    const onPaste = () => {
      setPasteCount(p => p + 1);
    };

    const onKeyDown = (e) => {
      const now = Date.now();
      const last = lastKeyRef.current;

      if (last && now - last < 80) {
        burstCountRef.current += 1;
      } else {
        idleBurstRef.current += 1;
      }

      lastKeyRef.current = now;

      keystrokesRef.current.push({
        key: e.key.length === 1 ? 'char' : e.key,
        ts: now,
      });

      if (keystrokesRef.current.length > 200) {
        keystrokesRef.current.shift();
      }

      if (burstCountRef.current >= 25) {
        sendIntegrityEvent('burst_event', {
          burstCount: burstCountRef.current,
          recentKeys: keystrokesRef.current.slice(-30),
        });
        burstCountRef.current = 0;
      }

      if (keystrokesRef.current.length % 50 === 0) {
        sendIntegrityEvent('keystroke_stats', {
          total: keystrokesRef.current.length,
          burstCount: burstCountRef.current,
          idleCount: idleBurstRef.current,
        });
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('paste', onPaste);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [session?.sessionId, phase, sendIntegrityEvent]);

  useEffect(() => {
    if (!webcamOn || !session?.sessionId || phase !== 'interview') return;

    let cancelled = false;
    let intervalId;

    const startCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video:true, audio:false });
        if (cancelled) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        intervalId = setInterval(() => {
          try {
            const video = videoRef.current;
            const canvas = canvasRef.current;

            if (!video || !canvas || !video.videoWidth) return;

            canvas.width = 180;
            canvas.height = 120;

            const ctx = canvas.getContext('2d');
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

            const img = canvas.toDataURL('image/jpeg', 0.35);

            sendIntegrityEvent('webcam_snapshot', {
              img,
              faceDetected: true,
            });
          } catch (e) {
            // ignore
          }
        }, 30000);
      } catch (e) {
        setWebcamOn(false);
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      clearInterval(intervalId);
      streamRef.current?.getTracks()?.forEach(t => t.stop());
      streamRef.current = null;
    };
  }, [webcamOn, session?.sessionId, phase, sendIntegrityEvent]);

  useEffect(() => {
    if (phase !== 'interview' || !session) return;

    setRemaining((session.duration || 45) * 60);

    if (timerRef.current) clearInterval(timerRef.current);

    timerRef.current = setInterval(() => {
      setRemaining(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          completeInterview();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [phase, session]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior:'smooth' });
  }, [chatMsgs]);

  const iType = session?.interviewType || 'coding';

  // Consumes the streaming ai-question-stream endpoint, calling onToken as
  // each chunk arrives so the caller can append it to a chat message live.
  const streamAiQuestion = useCallback(async (sessionId, body, onToken) => {
    const authHeaders = await getAuthHeaders();
    const res = await fetch(`${API_BASE}/mock-interview/${sessionId}/ai-question-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify(body),
    });
    if (!res.ok || !res.body) throw new Error(`Stream request failed: ${res.status}`);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop(); // keep any incomplete trailing chunk for next read

      for (const part of parts) {
        if (!part.startsWith('data: ')) continue;
        const token = part.slice(6);
        if (token === '[DONE]') continue;
        fullText += token;
        onToken(fullText);
      }
    }
    return fullText;
  }, []);

  // Asks the AI for the next line. answerText is null for the opening question.
  const talk = async (sessionId, problem, answerText, history) => {
    const isOpening = answerText === null;
    setLoadingIds(prev => ({ ...prev, [problem.id]: true }));
    updateChat(problem.id, msgs => [...msgs, { role:'interviewer', text:'' }]);
    const show = (text) => updateChat(problem.id, msgs => [...msgs.slice(0, -1), { role:'interviewer', text }]);

    try {
      const text = await streamAiQuestion(sessionId, {
        problemId: problem.id,
        conversation: history,
        ...(isOpening ? {} : { userAnswer: answerText }),
        ...(TALK_TYPES.includes(session?.interviewType) ? {} : { code: (codeRef.current.code || '').slice(0, 50000), language: codeRef.current.language || '' }),
      }, show);
      if (!text.trim()) throw new Error('The AI sent an empty reply');
    } catch (e) {
      console.error('AI interviewer error:', e);
      // Say honestly that the AI is away, and still give the candidate something to answer.
      show(isOpening
        ? `${problem.title}${/[.?!]$/.test(problem.title) ? '' : '.'} Tell me how you would start. (The AI interviewer is not answering right now. What you write is still saved for your report.)`
        : 'The AI interviewer is not answering right now. Your answer is saved for your report, so please continue or go to the next question.');
    } finally {
      setLoadingIds(prev => ({ ...prev, [problem.id]: false }));
    }
  };

  const askInterviewer = async (answerText) => {
    if (!session?.sessionId || !currentProblem || chatLoading) return;
    await talk(session.sessionId, currentProblem, answerText, chatMsgs.filter(m => m.text).slice(-20).map(m => ({ ...m, text: m.text.slice(0, 5000) })));
  };

  const sendChatMsg = async () => {
    if (!chatInput.trim() || chatLoading) return;

    const msg = chatInput.trim().slice(0, 5000);
    setChatInput('');
    updateChat(currentProblem.id, msgs => [...msgs, { role:'candidate', text:msg }]);
    await askInterviewer(msg);
  };

  const startInterview = async (
    selectedCompany,
    selectedTopics = [],
    interviewType = 'coding',
    jdText = '',
    realWorld = false,
    aiAssistEnabled = false,
    { stage = null, duration = null } = {}
  ) => {
    setStartError(null);

    try {
      const authHeaders = await getAuthHeaders();
      const res = await axios.post(`${API_BASE}/mock-interview/start`, {
        userId: user?.uid,
        company: selectedCompany,
        topics: selectedTopics,
        interviewType,
        jdText,
        realWorld,
        aiAssistEnabled,
        stage,     // e.g. 'screen', 'onsite', 'loop', 'bar-raiser' (see companyPersonas.js rounds)
        duration,  // minutes for the chosen round
      }, { headers: authHeaders });

      if (!res.data.success) {
        throw new Error(res.data.error || 'Failed to start interview');
      }

      setCompany(selectedCompany);
      // The chosen round's length wins, so the timer is right even before the backend stores it
      setSession({ ...res.data, stage: res.data.stage || stage, duration: duration || res.data.duration });
      setProbIdx(0);
      setSolved([]);
      finishing.current = false;
      setTabSwitches(0);
      setPasteCount(0);
      setChats({});
      setLoadingIds({});
      setChatInput('');
      setTalkOpen(true);
      setPhase('arrival');
    } catch (e) {
      console.error('Start interview failed:', e);
      setStartError(e.response?.data?.error || e.message || 'Could not start interview');
    }
  };

  // The interviewer speaks first on every question, but only once.
  const openQuestion = (index) => {
    const problem = session?.problems?.[index];
    if (!problem || session.interviewType === 'ai-native' || (chats[problem.id] || []).length > 0) return;
    talk(session.sessionId, problem, null, []);
  };

  const goToProblem = (index) => {
    if (index === probIdx || !session?.problems?.[index]) return;
    // Keep an answer that was typed but not sent.
    if (chatInput.trim() && !chatLoading) sendChatMsg(); else setChatInput('');
    codeRef.current = { code: '', language: '' };
    setProbIdx(index);
    openQuestion(index);
  };

  // Sends code to the interview. CodeEditor runs the tests and passes the results in.
  // Errors are thrown on purpose: CodeEditor shows them, so nobody thinks a lost answer was saved.
  const handleSubmitCode = async (code, language, results = []) => {
    if (!session?.sessionId || !currentProblem) throw new Error('The interview is not ready yet');
    const total = results.length;
    const passed = results.filter(r => r.passed).length;
    const allPassed = total > 0 && passed === total;

    const authHeaders = await getAuthHeaders();
    const res = await axios.post(`${API_BASE}/mock-interview/${session.sessionId}/submit`, {
      problemId: currentProblem.id, code, language, passed, total, allPassed, tabSwitches, pasteCount,
    }, { headers: authHeaders }).catch((e) => { throw new Error(e.response?.data?.error || e.message); });
    if (!res.data?.success) throw new Error(res.data?.error || 'Please try again');

    if (allPassed) setSolved(prev => [...new Set([...prev, currentProblem.id])]);
    return {
      passed: allPassed,
      message: allPassed ? `All ${total} tests passed. Submitted.`
        : total > 0 ? `Submitted. ${passed} of ${total} tests passed. Your best attempt counts.`
        : 'Submitted. This problem has no automatic tests, so the AI report will review your code.',
    };
  };

  const finishing = useRef(false);
  const completeInterview = async () => {
    if (!session?.sessionId || finishing.current) return;
    finishing.current = true; // the timer and the Finish button must not both send

    try {
      const authHeaders = await getAuthHeaders();
      const res = await axios.post(`${API_BASE}/mock-interview/${session.sessionId}/complete`, {
        userId: user?.uid,
        ...(draftRef.current ? { finalAnswer: draftRef.current } : {}),
      }, { headers: authHeaders });

      if (res.data.success) {
        const finalResult = {
          ...res.data,
          sessionId: session.sessionId,
          userId: user?.uid,
          totalProbs: session.problems?.length || 0,
          interviewType: session.interviewType,
        };

        setResult(finalResult);
        setPhase('reviewing');

        const xpAwarded = res.data.xpAwarded || 0; // the server decides, so both always agree
        if (setUserData && xpAwarded > 0) {
          setUserData(prev => ({
            ...(prev || {}),
            xp: ((prev || {}).xp || 0) + xpAwarded,
            mockInterviews: ((prev || {}).mockInterviews || 0) + 1,
          }));
        }
      }
    } catch (e) {
      console.error('Complete interview failed:', e);
      setPhase('result');
      setResult({
        sessionId: session.sessionId,
        userId: user?.uid,
        totalScore: 0,
        maxScore: 0,
        pct: 0,
        solvedCount: solved.length,
        totalProbs: session.problems?.length || 0,
        feedback: 'Interview completed, but report generation failed.',
        interviewType: session.interviewType,
      });
    }
  };

  const nextProblem = () => {
    if (!session?.problems) return;

    if (probIdx < session.problems.length - 1) {
      goToProblem(probIdx + 1);
    } else {
      completeInterview();
    }
  };

  const redoInterview = () => {
    setPhase('select');
    setSession(null);
    setResult(null);
    setProbIdx(0);
    setSolved([]);
    setChats({});
    setChatInput('');
    setStartError(null);
  };
    const goHome = () => {
    navigate('/world');
  };

  if (phase === 'select') {
       return <InterviewSetup onStart={startInterview} error={startError} />;
  }

  if (phase === 'reviewing') {
    return (
      <ReviewingScreen
        company={company !== 'general' && CONFIGS[company]?.company ? CONFIGS[company].company : ''}
        onDone={() => setPhase('result')}
      />
    );
  }

  if (phase === 'result') {
    return (
      <InterviewResult
        result={result}
        company={company}
        onRedo={redoInterview}
        onHome={goHome}
      />
    );
  }

  if (phase === 'arrival') {
    return (
      <ArrivalSequence
        company={company}
        config={CONFIGS[company] || CONFIGS.general}
        interviewType={session?.interviewType}
        stage={session?.stage}
        userName={userData?.displayName || user?.displayName || 'Candidate'}
        sessionId={session?.sessionId}
        onEnterInterview={() => {
          setPhase('interview');
          openQuestion(0);
        }}
      />
    );
  }

  if (!session || !currentProblem) {
    return (
      <div style={{
        minHeight:'100vh',
        background:'#0b0f1a',
        color:'#eef1f8',
        display:'flex',
        alignItems:'center',
        justifyContent:'center',
        fontFamily:'var(--font-ui)',
      }}>
        Loading interview...
      </div>
    );
  }

  const isChatType = TALK_TYPES.includes(iType);

  const isSpecialArchitectureType = [
    'db-debug',
    'api-integration',
    'cloud-arch',
    'distributed-systems',
    'behavioral',
    'system-design',
  ].includes(iType);

  const displayConfig = CONFIGS[company] || CONFIGS.general;
  // Same interviewer and colours the candidate met on the arrival screen
  const companyExp = ['coding', 'system-design', 'behavioral'].includes(iType) && company !== 'general' && EXPERIENCE_KEYS.includes(company)
    ? getExperience(company, session?.stage, iType) : null;


  const activeColor = '#a78bfa'; // app accent (var(--app-accent)); a hex because it is combined with alpha suffixes

  if (iType === 'ai-native') {
    return (
      <AINativeIDE
        user={user}
        session={session}
        currentProblem={currentProblem}
        remaining={remaining}
        onComplete={completeInterview}
        onNext={nextProblem}
        tabSwitches={tabSwitches}
        pasteCount={pasteCount}
        webcamOn={webcamOn}
        setWebcamOn={setWebcamOn}
        observeOpen={observeOpen}
        setObserveOpen={setObserveOpen}
      />
    );
  }

  return (
    <div style={{
      height:'100vh',
      background:'#0b0f1a',
      color:'#eef1f8',
      fontFamily:'var(--font-ui)',
      display:'flex',
      flexDirection:'column',
      overflow:'hidden',
    }}>
      <style>{`
        .mi-split, .mi-code { flex:1; display:flex; min-height:0; }
        .mi-code { position:relative; }
        .mi-talk { width:340px; flex-shrink:0; display:flex; flex-direction:column; min-height:0; border-left:1px solid #273148; background:#0b0f1a; }
        .mi-talk-close { display:none; }
        @media (max-width: 900px) {
          .mi-split { flex-direction:column; }
          .mi-split > .mi-side { width:auto !important; max-height:34%; border-right:0 !important; border-bottom:1px solid #273148; }
          .mi-head { height:auto !important; flex-wrap:wrap; gap:8px; padding:8px 12px !important; }
          .mi-head > div { gap:8px !important; flex-wrap:wrap; }
          .mi-talk { position:absolute; inset:0; width:auto; z-index:20; border-left:0; }
          .mi-talk-close { display:block; margin:10px 14px 0; min-height:40px; border:1px solid #273148; border-radius:8px; background:#121828; color:#eef1f8; font:700 13px var(--font-ui); cursor:pointer; }
        }
        /* The site menu would cover Next and Finish during an interview */
        @media (max-width: 640px) { nav.fixed.bottom-0 { display:none; } }
      `}</style>
      {companyExp && <div aria-hidden="true" style={{ height:3, flexShrink:0, background:`linear-gradient(90deg, ${companyExp.palette.join(', ')})` }} />}
      {/* Header */}
      <div className="mi-head" style={{
        height:56,
        background:'#121828',
        borderBottom:'1px solid #273148',
        display:'flex',
        alignItems:'center',
        justifyContent:'space-between',
        padding:'0 20px',
        flexShrink:0,
      }}>
        <div style={{ display:'flex', alignItems:'center', gap:12 }}>
          <BackButton label="Exit" onClick={() => setPhase('select')} />

          <div style={{
            width:34,
            height:34,
            borderRadius:10,
            background:`${activeColor}18`,
            border:`1px solid ${activeColor}44`,
            display:'flex',
            alignItems:'center',
            justifyContent:'center',
            fontSize:18,
          }}>
            {iType === 'recruiter-call' ? '📞'
              : iType === 'management-round' ? '🎯'
              : iType === 'db-debug' ? '🗄️'
              : iType === 'api-integration' ? '🔌'
              : iType === 'cloud-arch' ? '☁️'
              : iType === 'distributed-systems' ? '🌐'
              : iType === 'system-design' ? '🏗️'
              : iType === 'behavioral' ? '🎙️'
              : iType === 'technical-screening' ? '📋'
              : iType === 'frontend' ? '🖥️'
              : iType === 'ai-fluency' ? '🤖'
              : iType === 'personalized' ? '📄'
              : iType === 'voice' ? '🎤'
              : iType === 'autonomous' ? '🧠'
              : displayConfig.logo}
          </div>

          <div>
            <div style={{ color:'#eef1f8', fontSize:13, fontWeight:800 }}>
              {interviewTitle(iType, company)}
            </div>
            <div style={{ color:'#a3acc2', fontSize:10 }}>
              {isChatType ? 'Question' : 'Problem'} {probIdx + 1}/{session.problems?.length || 1}
              {isChatType ? ' • Conversation mode' : ' • Coding mode'}
              {companyExp ? ` • with ${companyExp.interviewer.name}, ${companyExp.interviewer.role}` : ''}
            </div>
          </div>
        </div>

        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <div style={{
            background:remaining < 300 ? '#ff6b6b22' : '#0b0f1a',
            border:`1px solid ${remaining < 300 ? '#ff6b6b55' : '#273148'}`,
            borderRadius:10,
            padding:'7px 12px',
            color:remaining < 300 ? '#ff6b6b' : '#eef1f8',
            fontSize:13,
            fontWeight:900,
            fontFamily:'var(--font-mono)',
          }}>
            ⏱ {formatTime(remaining)}
          </div>

          {!isChatType && (
            <button
              type="button"
              aria-pressed={talkOpen}
              onClick={() => setTalkOpen(o => !o)}
              style={{
                background:talkOpen ? `${activeColor}22` : '#0b0f1a',
                border:`1px solid ${talkOpen ? activeColor + '55' : '#273148'}`,
                borderRadius:8,
                color:talkOpen ? activeColor : '#a3acc2',
                cursor:'pointer',
                fontSize:12,
                padding:'7px 10px',
                fontWeight:700,
              }}
            >
              Interviewer
            </button>
          )}

          <button
            onClick={() => setObserveOpen(o => !o)}
            style={{
              background:observeOpen ? '#35c4e622' : '#0b0f1a',
              border:`1px solid ${observeOpen ? '#35c4e655' : '#273148'}`,
              borderRadius:8,
              color:observeOpen ? '#35c4e6' : '#a3acc2',
              cursor:'pointer',
              fontSize:12,
              padding:'7px 10px',
              fontWeight:700,
            }}
          >
            Observer
          </button>

          <button
            onClick={() => setWebcamOn(w => !w)}
            style={{
              background:webcamOn ? '#3ddc9722' : '#0b0f1a',
              border:`1px solid ${webcamOn ? '#3ddc9755' : '#273148'}`,
              borderRadius:8,
              color:webcamOn ? '#3ddc97' : '#a3acc2',
              cursor:'pointer',
              fontSize:12,
              padding:'7px 10px',
              fontWeight:700,
            }}
          >
            {webcamOn ? 'Camera on' : 'Camera off'}
          </button>

          <button
            onClick={completeInterview}
            style={{
              background:activeColor,
              border:'none',
              borderRadius:8,
              color:'#04141a',
              cursor:'pointer',
              fontSize:12,
              fontWeight:800,
              padding:'8px 14px',
            }}
          >
            Finish
          </button>
        </div>
      </div>

      {/* Hidden webcam/canvas */}
      <video ref={videoRef} style={{ display:'none' }} muted playsInline />
      <canvas ref={canvasRef} style={{ display:'none' }} />

      {/* Body */}
      <div style={{ flex:1, display:'flex', minHeight:0 }}>
        {observeOpen && (
          <LiveObserverPanel
            sessionId={session.sessionId}
            displayColor={activeColor}
            onClose={() => setObserveOpen(false)}
          />
        )}

        <div style={{ flex:1, minWidth:0, display:'flex', flexDirection:'column' }}>
          {/* Voice UI */}
          {iType === 'voice' && (
            <VoiceInterview
              chatMsgs={chatMsgs}
              chatLoading={chatLoading}
              chatEndRef={chatEndRef}
              askInterviewer={askInterviewer}
              setChatMsgs={(change) => updateChat(currentProblem.id, change)}
            />
          )}

          {/* ── Database Debugging UI ── */}
          {iType === 'db-debug' && currentProblem && (
            <div className="mi-split">
              <div className="mi-side" style={{ width:'45%', display:'flex', flexDirection:'column', borderRight:'1px solid #273148', overflow:'hidden' }}>
                <div style={{ padding:'16px 20px', borderBottom:'1px solid #273148', background:'#121828', flexShrink:0 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
                    <span style={{ background:'#35c4e622', border:'1px solid #35c4e644', borderRadius:12, padding:'2px 10px', color:'#35c4e6', fontSize:10, fontWeight:700 }}>
                      DB DEBUG
                    </span>
                    <span style={{
                      background:({Easy:'#3ddc9722', Medium:'#f2c14e22', Hard:'#ff6b6b22'})[currentProblem.difficulty] || '#88888822',
                      border:`1px solid ${({Easy:'#3ddc9744', Medium:'#f2c14e44', Hard:'#ff6b6b44'})[currentProblem.difficulty] || '#88888844'}`,
                      borderRadius:12,
                      padding:'2px 10px',
                      color:({Easy:'#3ddc97', Medium:'#f2c14e', Hard:'#ff6b6b'})[currentProblem.difficulty] || '#888',
                      fontSize:10,
                      fontWeight:700,
                    }}>
                      {currentProblem.difficulty}
                    </span>
                  </div>

                  <h2 style={{ margin:'0 0 6px', color:'#eef1f8', fontSize:15, fontWeight:800 }}>
                    {currentProblem.title}
                  </h2>

                  {currentProblem.scenario && (
                    <p style={{ margin:'0 0 8px', color:'#a3acc2', fontSize:12, lineHeight:1.6 }}>
                      {currentProblem.scenario}
                    </p>
                  )}

                  {currentProblem.objective && (
                    <div style={{ background:'#35c4e608', border:'1px solid #35c4e622', borderRadius:8, padding:'8px 10px' }}>
                      <div style={{ color:'#35c4e6', fontSize:9, fontWeight:700, textTransform:'uppercase', marginBottom:4 }}>
                        OBJECTIVE
                      </div>
                      <div style={{ color:'#a3acc2', fontSize:11, lineHeight:1.6 }}>
                        {currentProblem.objective}
                      </div>
                    </div>
                  )}
                </div>

                {currentProblem.schema && (
                  <div style={{ flex:1, overflow:'hidden', display:'flex', flexDirection:'column' }}>
                    <div style={{ padding:'8px 20px', borderBottom:'1px solid #273148', background:'#0b0f1a', flexShrink:0 }}>
                      <span style={{ color:'#a3acc2', fontSize:10, fontWeight:700, textTransform:'uppercase' }}>
                        Schema / Code
                      </span>
                    </div>
                    <pre style={{
                      flex:1,
                      margin:0,
                      padding:'14px 20px',
                      color:'#88d4ff',
                      fontSize:11,
                      fontFamily:'var(--font-mono)',
                      lineHeight:1.7,
                      overflowY:'auto',
                      overflowX:'auto',
                      whiteSpace:'pre',
                      background:'#0b0f1a',
                    }}>
                      {currentProblem.schema}
                    </pre>
                  </div>
                )}
              </div>

              <InterviewScene
                color="#35c4e6"
                icon="🗄️"
                title="DB Engineer Interviewer"
                subtitle="Diagnose → EXPLAIN → Index → Rewrite"
                placeholder="What's your diagnosis? Start with your analysis..."
                chatMsgs={chatMsgs}
                chatLoading={chatLoading}
                chatEndRef={chatEndRef}
                chatInput={chatInput}
                setChatInput={setChatInput}
                sendChatMsg={sendChatMsg}
              />
            </div>
          )}
                    {/* ── API Integration UI ── */}
          {iType === 'api-integration' && currentProblem && (
            <div className="mi-split">
              <SideRequirementPanel
                color="#f97316"
                icon="🔌"
                title={currentProblem.title}
                requirements={currentProblem.requirements}
                probeTitle="PROBE AREAS"
                probes={['Idempotency','Error handling','Security','Scalability','Failure modes']}
              />

              <InterviewScene
                color="#f97316"
                icon="🔌"
                title="API Architect Interviewer"
                subtitle="Design → Failure cases → Security → Scale"
                placeholder="Walk through your design approach..."
                chatMsgs={chatMsgs}
                chatLoading={chatLoading}
                chatEndRef={chatEndRef}
                chatInput={chatInput}
                setChatInput={setChatInput}
                sendChatMsg={sendChatMsg}
              />
            </div>
          )}

          {/* ── Behavioral UI ── */}
          {iType === 'behavioral' && (
            <div className="mi-split">
              <SideRequirementPanel
                color="#3ddc97"
                icon="🎙️"
                title={currentProblem.title}
                probeTitle="STRUCTURE YOUR ANSWER"
                probes={['Situation: what was going on?','Task: what did you need to do?','Action: what did you do yourself?','Result: how did it end?']}
              />

              <InterviewScene
                color="#3ddc97"
                icon="🎙️"
                title={companyExp?.interviewer?.name || 'Behavioral Interviewer'}
                subtitle="Answer naturally. The interviewer will ask follow-ups."
                placeholder="Type your answer. Shift + Enter for a new line."
                chatMsgs={chatMsgs}
                chatLoading={chatLoading}
                chatEndRef={chatEndRef}
                chatInput={chatInput}
                setChatInput={setChatInput}
                sendChatMsg={sendChatMsg}
              />
            </div>
          )}

          {/* ── System Design UI ── */}
          {iType === 'system-design' && (
            <div className="mi-split">
              <SideRequirementPanel
                color="#f2c14e"
                icon="🏗️"
                title={currentProblem.title}
                requirements={currentProblem.requirements}
                probeTitle="TOPICS"
                probes={currentProblem.topics || []}
              />

              <InterviewScene
                color="#f2c14e"
                icon="🏗️"
                title={companyExp?.interviewer?.name || 'System Design Interviewer'}
                subtitle="Requirements → Components → Data → Trade-offs"
                placeholder="Start with the main components..."
                chatMsgs={chatMsgs}
                chatLoading={chatLoading}
                chatEndRef={chatEndRef}
                chatInput={chatInput}
                setChatInput={setChatInput}
                sendChatMsg={sendChatMsg}
              />
            </div>
          )}

          {/* ── Cloud Architecture UI ── */}
          {iType === 'cloud-arch' && currentProblem && (
            <div className="mi-split">
              <SideRequirementPanel
                color="#a78bfa"
                icon="☁️"
                title={currentProblem.title}
                requirements={currentProblem.requirements}
                probeTitle="ALWAYS DISCUSS"
                probes={['Cost at scale','Failure recovery','Multi-region trade-offs','Managed vs self-hosted','Observability']}
              />

              <InterviewScene
                color="#a78bfa"
                icon="☁️"
                title="Cloud Architect Interviewer"
                subtitle="SLA → Architecture → Cost → Failure recovery"
                placeholder="Start with your high-level cloud architecture..."
                chatMsgs={chatMsgs}
                chatLoading={chatLoading}
                chatEndRef={chatEndRef}
                chatInput={chatInput}
                setChatInput={setChatInput}
                sendChatMsg={sendChatMsg}
              />
            </div>
          )}

          {/* ── Distributed Systems UI ── */}
          {iType === 'distributed-systems' && currentProblem && (
            <div className="mi-split">
              <div className="mi-side" style={{ width:260, borderRight:'1px solid #273148', padding:'18px 16px', overflowY:'auto', flexShrink:0, background:'#121828' }}>
                <div style={{ color:'#ec4899', fontSize:12, fontWeight:900, marginBottom:6 }}>
                  {currentProblem.title}
                </div>

                {currentProblem.scenario && (
                  <div style={{ color:'#a3acc2', fontSize:11, lineHeight:1.6, marginTop:10 }}>
                    {currentProblem.scenario}
                  </div>
                )}

                <div style={{ marginTop:16, background:'#ec489908', border:'1px solid #ec489922', borderRadius:10, padding:10 }}>
                  <div style={{ color:'#ec4899', fontSize:9, fontWeight:700, marginBottom:6 }}>
                    PROBE AREAS
                  </div>
                  {['Consistency model','Partition behavior','Failure recovery','Conflict resolution','Trade-offs'].map(t => (
                    <div key={t} style={{ color:'#a3acc2', fontSize:10, marginBottom:4 }}>
                      • {t}
                    </div>
                  ))}
                </div>
              </div>

              <InterviewScene
                color="#ec4899"
                icon="🌐"
                title="Distributed Systems Interviewer"
                subtitle="CAP → Consensus → Failure modes → Trade-offs"
                placeholder="Explain your first instinct about the system failure..."
                chatMsgs={chatMsgs}
                chatLoading={chatLoading}
                chatEndRef={chatEndRef}
                chatInput={chatInput}
                setChatInput={setChatInput}
                sendChatMsg={sendChatMsg}
              />
            </div>
          )}

          {/* Generic chat-only UI */}
          {isChatType && !isSpecialArchitectureType && iType !== 'voice' && (
            <div className="mi-split">
              <InterviewScene
                color={activeColor}
                icon={
                  iType === 'recruiter-call' ? '📞'
                  : iType === 'management-round' ? '🎯'
                  : iType === 'technical-screening' ? '📋'
                  : iType === 'ai-fluency' ? '🤖'
                  : iType === 'personalized' ? '📄'
                  : iType === 'autonomous' ? '🧠'
                  : '🎙️'
                }
                title={
                  iType === 'recruiter-call' ? 'Recruiter'
                  : iType === 'management-round' ? 'Hiring Manager'
                  : iType === 'technical-screening' ? 'Technical Screener'
                  : iType === 'ai-fluency' ? 'AI Fluency Interviewer'
                  : iType === 'personalized' ? 'Personalized Interviewer'
                  : iType === 'autonomous' ? 'Autonomous AI Interviewer'
                  : 'Behavioral Interviewer'
                }
                subtitle={
                  iType === 'recruiter-call' ? 'A quick, friendly first conversation.'
                  : iType === 'management-round' ? 'A candid conversation about fit, growth, and team dynamics.'
                  : 'Answer naturally. The interviewer will ask follow-ups.'
                }
                placeholder="Type your answer..."
                chatMsgs={chatMsgs}
                chatLoading={chatLoading}
                chatEndRef={chatEndRef}
                chatInput={chatInput}
                setChatInput={setChatInput}
                sendChatMsg={sendChatMsg}
              />
            </div>
          )}

          {/* Coding / Frontend editor UI, with the interviewer beside it */}
          {!isChatType && (
            <div className="mi-code">
              <div style={{ flex:1, minWidth:0 }}>
                <CodeEditor
                  problem={currentProblem}
                  user={user}
                  onSubmit={handleSubmitCode}
                  hideHints
                  tabSwitches={tabSwitches}
                  pasteCount={pasteCount}
                  mockInterview
                  aiAssistEnabled={session.aiAssistEnabled}
                  sessionId={session.sessionId}
                  codeRef={codeRef}
                />
              </div>

              {talkOpen && (
                <aside className="mi-talk" aria-label="Interviewer">
                  <button type="button" className="mi-talk-close" onClick={() => setTalkOpen(false)}>Hide interviewer</button>
                  <InterviewScene
                    compact
                    color={activeColor}
                    icon={companyExp ? '🎙️' : '💬'}
                    title={companyExp?.interviewer?.name || 'Interviewer'}
                    subtitle={companyExp?.interviewer?.role || 'Explain your thinking while you code'}
                    placeholder="Explain your approach..."
                    chatMsgs={chatMsgs}
                    chatLoading={chatLoading}
                    chatEndRef={chatEndRef}
                    chatInput={chatInput}
                    setChatInput={setChatInput}
                    sendChatMsg={sendChatMsg}
                  />
                </aside>
              )}
            </div>
          )}
                    {/* Bottom navigation */}
          <div style={{
            height:54,
            background:'#121828',
            borderTop:'1px solid #273148',
            display:'flex',
            alignItems:'center',
            justifyContent:'space-between',
            padding:'0 18px',
            flexShrink:0,
          }}>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              {session.problems?.map((p, i) => (
                <button
                  key={p.id || i}
                  onClick={() => {
                    goToProblem(i);
                  }}
                  style={{
                    width:30,
                    height:30,
                    borderRadius:'50%',
                    background:i === probIdx ? activeColor : solved.includes(p.id) ? '#3ddc97' : '#0b0f1a',
                    border:`1px solid ${i === probIdx ? activeColor : solved.includes(p.id) ? '#3ddc97' : '#273148'}`,
                    color:i === probIdx || solved.includes(p.id) ? '#fff' : '#a3acc2',
                    cursor:'pointer',
                    fontSize:12,
                    fontWeight:800,
                  }}
                >
                  {solved.includes(p.id) ? '✓' : i + 1}
                </button>
              ))}
            </div>

            <div style={{ display:'flex', alignItems:'center', gap:10 }}>
              <button
                onClick={() => {
                  if (probIdx > 0) {
                    goToProblem(probIdx - 1);
                  }
                }}
                disabled={probIdx === 0}
                style={{
                  background:'#0b0f1a',
                  border:'1px solid #273148',
                  borderRadius:8,
                  color:probIdx === 0 ? '#a3acc2' : '#a3acc2',
                  cursor:probIdx === 0 ? 'not-allowed' : 'pointer',
                  fontSize:12,
                  padding:'8px 12px',
                }}
              >
                ← Previous
              </button>

              <button
                onClick={nextProblem}
                style={{
                  background:activeColor,
                  border:'none',
                  borderRadius:8,
                  color:'#04141a',
                  cursor:'pointer',
                  fontSize:12,
                  fontWeight:800,
                  padding:'8px 14px',
                }}
              >
                {probIdx < session.problems.length - 1 ? 'Next →' : 'Finish Interview'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Shared side panel for API / Cloud modes ───────────────────────────────────
function SideRequirementPanel({ color, icon, title, requirements = [], probeTitle, probes = [] }) {
  return (
    <div className="mi-side" style={{
      width:240,
      borderRight:'1px solid #273148',
      padding:'18px 16px',
      overflowY:'auto',
      flexShrink:0,
      background:'#121828',
    }}>
      <div style={{ color, fontSize:12, fontWeight:900, marginBottom:6 }}>
        {icon} {title}
      </div>

      {requirements && requirements.length > 0 && (
        <div>
          <div style={{ color:'#a3acc2', fontSize:9, fontWeight:700, textTransform:'uppercase', marginBottom:8, marginTop:12 }}>
            Requirements
          </div>
          {requirements.map((r, i) => (
            <div key={i} style={{ color:'#a3acc2', fontSize:11, marginBottom:7, display:'flex', gap:6, lineHeight:1.5 }}>
              <span style={{ color, flexShrink:0, marginTop:1 }}>→</span>
              {r}
            </div>
          ))}
        </div>
      )}

      {probes.length > 0 && (
        <div style={{ marginTop:14, background:`${color}08`, border:`1px solid ${color}22`, borderRadius:10, padding:10 }}>
          <div style={{ color, fontSize:9, fontWeight:700, marginBottom:6 }}>
            {probeTitle}
          </div>
          {probes.map(t => (
            <div key={t} style={{ color:'#a3acc2', fontSize:10, marginBottom:4 }}>
              • {t}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Shared chat panel ─────────────────────────────────────────────────────────
function ChatPanel({
  color,
  icon,
  title,
  subtitle,
  placeholder,
  chatMsgs,
  chatLoading,
  chatEndRef,
  chatInput,
  setChatInput,
  sendChatMsg,
}) {
  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', background:'#121828' }}>
      <div style={{
        padding:'12px 16px',
        borderBottom:'1px solid #273148',
        display:'flex',
        alignItems:'center',
        gap:8,
        flexShrink:0,
      }}>
        <span style={{ fontSize:18 }}>{icon}</span>
        <div>
          <div style={{ color, fontSize:12, fontWeight:900 }}>{title}</div>
          <div style={{ color:'#a3acc2', fontSize:9 }}>{subtitle}</div>
        </div>
      </div>

      <div style={{
        flex:1,
        overflowY:'auto',
        padding:'12px 16px',
        display:'flex',
        flexDirection:'column',
        gap:8,
      }}>
        {chatMsgs.length === 0 && !chatLoading && (
          <div style={{ color:'#a3acc2', fontSize:12, textAlign:'center', padding:32 }}>
            Interviewer is ready. Start your answer.
          </div>
        )}

        {chatMsgs.map((m, i) => (
          <div
            key={i}
            style={{
              alignSelf:m.role === 'candidate' ? 'flex-end' : 'flex-start',
              maxWidth:'85%',
              background:m.role === 'candidate' ? `${color}22` : '#273148',
              border:`1px solid ${m.role === 'candidate' ? color + '44' : '#273148'}`,
              borderRadius:m.role === 'candidate' ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
              padding:'8px 12px',
              color:m.role === 'candidate' ? '#eef1f8' : '#c9d1e2',
              fontSize:12,
              lineHeight:1.6,
            }}
          >
            {m.role === 'interviewer' && (
              <div style={{ color, fontSize:9, fontWeight:700, marginBottom:3 }}>
                INTERVIEWER
              </div>
            )}
            {m.text}
          </div>
        ))}

        {chatLoading && (
          <div style={{ color:'#a3acc2', fontSize:12 }}>
            Thinking...
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      <div style={{
        padding:'10px 14px',
        borderTop:'1px solid #273148',
        display:'flex',
        gap:6,
        background:'#121828',
        flexShrink:0,
      }}>
        <input
          value={chatInput}
          onChange={e => setChatInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') sendChatMsg(); }}
          placeholder={placeholder}
          style={{
            flex:1,
            background:'#0b0f1a',
            border:'1px solid #273148',
            borderRadius:8,
            padding:'9px 12px',
            color:'#eef1f8',
            fontSize:12,
            outline:'none',
          }}
        />
        <button
          onClick={sendChatMsg}
          disabled={chatLoading || !chatInput.trim()}
          style={{
            background:color,
            border:'none',
            borderRadius:8,
            color:'#fff',
            cursor:'pointer',
            fontSize:12,
            fontWeight:700,
            padding:'9px 16px',
            opacity:chatLoading || !chatInput.trim() ? 0.4 : 1,
          }}
        >
          Send
        </button>
      </div>
    </div>
  );
}
