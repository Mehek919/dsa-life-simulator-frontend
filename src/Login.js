import React, { useCallback, useEffect, useRef, useState } from 'react';
import { auth, provider as googleProvider } from './firebase';
import {
  signInWithPopup, signInWithRedirect, getRedirectResult,
  GoogleAuthProvider, GithubAuthProvider, OAuthProvider,
  sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink,
  linkWithCredential, updateProfile,
} from 'firebase/auth';
import { Link } from 'react-router-dom';
import { BackButton } from './components/MobileNav';
import { INSTAGRAM_URL } from './config';
import './Login.css';

// ── Providers ───────────────────────────────────────────────────────────────
const githubProvider = new GithubAuthProvider();
githubProvider.addScope('user:email');
const microsoftProvider = new OAuthProvider('microsoft.com');
microsoftProvider.setCustomParameters({ prompt: 'select_account' });

const PROVIDERS = {
  google: { label: 'Google', provider: googleProvider, credentialFromError: (e) => GoogleAuthProvider.credentialFromError(e) },
  github: { label: 'GitHub', provider: githubProvider, credentialFromError: (e) => GithubAuthProvider.credentialFromError(e) },
  microsoft: { label: 'Microsoft', provider: microsoftProvider, credentialFromError: (e) => OAuthProvider.credentialFromError(e) },
};

const EMAIL_KEY = 'emailForSignIn';
const SILENT = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']);
const FRIENDLY = {
  'auth/operation-not-allowed': "This sign-in method isn't switched on yet. Try another one.",
  'auth/unauthorized-domain': "Sign-in isn't allowed from this web address yet.",
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/invalid-email': "That email address doesn't look right.",
  'auth/invalid-action-code': 'This sign-in link has expired or was already used. Send yourself a new one.',
  'auth/expired-action-code': 'This sign-in link has expired. Send yourself a new one.',
  'auth/too-many-requests': 'Too many attempts. Wait a minute and try again.',
};

// Google refuses to sign people in inside the small browsers built into Instagram, Facebook, LinkedIn and
// similar apps (Error 403: disallowed_useragent). Visitors from Reels arrive in one of those.
const UA = typeof navigator === 'undefined' ? '' : navigator.userAgent || '';
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|LinkedInApp|TikTok|musical_ly|BytedanceWebview|Snapchat|; wv\)/i.test(UA);
const ANDROID = /Android/i.test(UA);

function Login({ onLogin }) {
  const stageRef = useRef(null);
  const pendingCred = useRef(null);   // credential waiting to be linked after an account-exists error
  const linkHandled = useRef(false);  // guards against React StrictMode running the effect twice
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [email, setEmail] = useState('');
  const [confirmingLink, setConfirmingLink] = useState(false);

  // Links any waiting credential, then hands the user to App.js (same contract as before).
  const finish = useCallback(async (user) => {
    if (pendingCred.current) {
      try { await linkWithCredential(user, pendingCred.current); }
      catch (e) { console.warn('Could not link accounts:', e.code); }
      pendingCred.current = null;
    }
    onLogin(user);
  }, [onLogin]);

  const fail = useCallback((err, providerKey) => {
    if (!err || SILENT.has(err.code)) return;
    if (err.code === 'auth/account-exists-with-different-credential') {
      const p = PROVIDERS[providerKey];
      pendingCred.current = p ? p.credentialFromError(err) : null;
      const addr = err.customData && err.customData.email;
      setError((addr || 'This email') + ' is already registered with another sign-in method. Sign in that way once and we will link '
        + (p ? p.label : 'this account') + ' to it.');
      return;
    }
    console.error('Sign-in failed:', err.code, err.message);
    setError(FRIENDLY[err.code] || 'Sign-in failed. Please try again.');
  }, []);

  // 3D scene: loaded after the page appears so first paint stays fast.
  useEffect(() => {
    let cleanup = null; let cancelled = false;
    import('./RankClimbScene')
      .then((m) => { if (!cancelled && stageRef.current) cleanup = m.default(stageRef.current); })
      .catch((e) => console.warn('3D scene unavailable:', e));
    return () => { cancelled = true; if (cleanup) cleanup(); };
  }, []);

  // Finishes a redirect sign-in (only used when a popup was blocked).
  useEffect(() => {
    getRedirectResult(auth).then((res) => { if (res && res.user) finish(res.user); }).catch((e) => fail(e));
  }, [finish, fail]);

  const completeEmailLink = useCallback(async (addr) => {
    setBusy('email'); setError('');
    try {
      const res = await signInWithEmailLink(auth, addr, window.location.href);
      try { window.localStorage.removeItem(EMAIL_KEY); } catch (e) { /* storage unavailable */ }
      window.history.replaceState(null, '', window.location.pathname);
      if (!res.user.displayName) {
        try { await updateProfile(res.user, { displayName: addr.split('@')[0] }); } catch (e) { /* name is optional */ }
      }
      setConfirmingLink(false);
      await finish(res.user);
    } catch (e) { fail(e); }
    finally { setBusy(null); }
  }, [finish, fail]);

  // Finishes an email-link sign-in when the user comes back from their inbox.
  useEffect(() => {
    if (linkHandled.current || !isSignInWithEmailLink(auth, window.location.href)) return;
    linkHandled.current = true;
    let stored = null;
    try { stored = window.localStorage.getItem(EMAIL_KEY); } catch (e) { /* storage unavailable */ }
    if (stored) completeEmailLink(stored);
    else { setConfirmingLink(true); setNotice('Enter the email you used to finish signing in.'); }
  }, [completeEmailLink]);

  const signInWith = async (key) => {
    setError(''); setNotice(''); setBusy(key);
    try {
      const res = await signInWithPopup(auth, PROVIDERS[key].provider);
      await finish(res.user);
    } catch (e) {
      if (e.code === 'auth/popup-blocked') { await signInWithRedirect(auth, PROVIDERS[key].provider); return; }
      fail(e, key);
    } finally { setBusy(null); }
  };

  const onEmailSubmit = async (e) => {
    e.preventDefault();
    const addr = email.trim(); if (!addr) return;
    if (confirmingLink) { completeEmailLink(addr); return; }
    setBusy('email'); setError(''); setNotice('');
    try {
      await sendSignInLinkToEmail(auth, addr, { url: window.location.origin + window.location.pathname, handleCodeInApp: true });
      try { window.localStorage.setItem(EMAIL_KEY, addr); } catch (err) { /* storage unavailable */ }
      setNotice('Magic link sent to ' + addr + '. Open it on this device to sign in.');
    } catch (err) { fail(err); }
    finally { setBusy(null); }
  };

  // Android can jump straight to the real browser. iPhones don't allow that, so we copy the link instead.
  const leaveApp = async () => {
    setError(''); setNotice('');
    if (ANDROID) {
      window.location.href = `intent://${window.location.host}${window.location.pathname}${window.location.search}#Intent;scheme=https;action=android.intent.action.VIEW;end`;
      return;
    }
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setNotice('Link copied. Open Safari or Chrome and paste it.');
    } catch (e) { setNotice('Open Safari or Chrome and go to ' + window.location.host); }
  };

  const ssoLabel = (key, label) => (busy === key ? 'Opening ' + label + '…' : 'Continue with ' + label);
  const signinRef = useRef(null);
  const toSignin = () => {
    const el = signinRef.current; if (!el) return;
    el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    const first = el.querySelector('.lg-sso'); if (first) setTimeout(() => first.focus({ preventScroll: true }), 400);
  };

  return (
    <div className="lg-page">
      <header className="lg-top">
        <div className="lg-brand">
          <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
            <rect x="2" y="18" width="8" height="10" rx="2" fill="#c98a52" />
            <rect x="11" y="11" width="8" height="17" rx="2" fill="#f2c14e" />
            <rect x="20" y="3" width="8" height="25" rx="2" fill="#35c4e6" />
          </svg>
          DSA Life Simulator
        </div>
        <nav className="lg-nav" aria-label="Page">
          <a href="#how">How it works</a>
          <button type="button" onClick={toSignin}>Sign in</button>
        </nav>
      </header>

      {/* ── Hero: what it is, in one look ── */}
      <div className="lg-hero">
        <main className="lg-copy">
          <p className="lg-eyebrow">Free coding interview practice</p>
          <h1>Interview prep, but it fights back.</h1>
          <p className="lg-lede">
            <b>DSA Life Simulator</b> helps you crack coding interviews. Practice the data structures and algorithms
            problems top tech companies ask, rehearse with an AI interviewer, and level up like in a game.
          </p>
          <ul className="lg-checks">
            <li><b>770+ interview problems</b> from Google, Amazon, Microsoft and 21 more</li>
            <li><b>AI mock interviews</b> with follow-up questions and a hiring report</li>
            <li><b>Game-style progress:</b> XP, streaks, ranks and live 1v1 battles</li>
          </ul>

          <section className="lg-signin" ref={signinRef} aria-labelledby="lg-signin-title">
            <h2 id="lg-signin-title">Start practicing for free</h2>
            <p className="lg-signin-sub">New here or coming back, the same buttons sign you in.</p>

            {IN_APP ? (<>
              <p className="lg-signin-sub">
                Google sign-in doesn't work inside this app's browser. {ANDROID ? 'Open the page in your normal browser, or get a sign-in link by email.' : 'Tap the menu (•••) and choose "Open in browser", or get a sign-in link by email.'}
              </p>
              <button className="lg-sso" onClick={leaveApp}>{ANDROID ? 'Open in my browser' : 'Copy the link'}</button>
            </>) : (<>
            <button className="lg-sso" onClick={() => signInWith('google')} disabled={!!busy}>
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.87 2.68-6.62z" />
                <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
                <path fill="#FBBC05" d="M3.96 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33z" />
                <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
              </svg>
              {ssoLabel('google', 'Google')}
            </button>

            <div className="lg-sso-row">
              <button className="lg-sso" onClick={() => signInWith('github')} disabled={!!busy}>
                <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true">
                  <path fill="#121826" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
                </svg>
                {busy === 'github' ? 'Opening…' : 'GitHub'}
              </button>
              <button className="lg-sso" onClick={() => signInWith('microsoft')} disabled={!!busy}>
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                  <rect x="1" y="1" width="7.5" height="7.5" fill="#F25022" />
                  <rect x="9.5" y="1" width="7.5" height="7.5" fill="#7FBA00" />
                  <rect x="1" y="9.5" width="7.5" height="7.5" fill="#00A4EF" />
                  <rect x="9.5" y="9.5" width="7.5" height="7.5" fill="#FFB900" />
                </svg>
                {busy === 'microsoft' ? 'Opening…' : 'Microsoft'}
              </button>
            </div>
            </>)}

            <div className="lg-or">or</div>

            <form className="lg-email" onSubmit={onEmailSubmit}>
              <label className="lg-sr" htmlFor="lg-email-input">Email address</label>
              <input id="lg-email-input" type="email" placeholder="you@college.edu" autoComplete="email" required
                value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy === 'email'} />
              <button type="submit" disabled={!!busy}>
                {busy === 'email' ? 'Sending…' : confirmingLink ? 'Finish signing in' : 'Email me a link'}
              </button>
            </form>

            {notice && <p className="lg-notice" role="status">{notice}</p>}
            {error && <p className="lg-error" role="alert">{error}</p>}

            <p className="lg-fine">
              Free, no credit card. Side effects may include enjoying dynamic programming.
              By continuing you agree to the <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.
            </p>
          </section>
        </main>

        <section className="lg-stage" ref={stageRef}
          aria-label="Animation: a player climbs from Bronze to Legend while an interviewer heckles, then gets hired">
          <p className="lg-stage-cap">Every problem you solve raises your rating. Climb from Bronze to Legend.</p>
        </section>
      </div>

      {/* ── How it works ── */}
      <section className="lg-sec" id="how" aria-labelledby="lg-how-title">
        <p className="lg-eyebrow">How it works</p>
        <h2 id="lg-how-title">From “I’m stuck on arrays” to “you’re hired” in three steps</h2>
        <ol className="lg-steps">
          <li>
            <span className="lg-step-n">1</span>
            <span className="lg-step-ic" aria-hidden="true">🎯</span>
            <h3>Pick your target company</h3>
            <p>Choose Google, Amazon, Stripe, TCS or a whole sector. You get a path built from the problems those companies actually ask.</p>
          </li>
          <li>
            <span className="lg-step-n">2</span>
            <span className="lg-step-ic" aria-hidden="true">💻</span>
            <h3>Solve problems as story missions</h3>
            <p>Each mission is a real DSA question: arrays, graphs, dynamic programming and more. Code in your browser, run the tests, earn XP.</p>
          </li>
          <li>
            <span className="lg-step-n">3</span>
            <span className="lg-step-ic" aria-hidden="true">🎙️</span>
            <h3>Prove it under pressure</h3>
            <p>Face an AI interviewer that pushes back like a real one and get a hiring report. Or battle another coder live, 1v1.</p>
          </li>
        </ol>
      </section>

      {/* ── What makes it different ── */}
      <section className="lg-sec" aria-labelledby="lg-diff-title">
        <p className="lg-eyebrow">Why it works</p>
        <h2 id="lg-diff-title">Most prep sites give you a list. We give you a reason to keep going.</h2>
        <div className="lg-diff">
          <div><small>Most prep sites</small><b>A long list of problems</b><span>→</span><strong>A guided path per company, with a story</strong></div>
          <div><small>Most prep sites</small><b>You practice alone, in silence</b><span>→</span><strong>An AI interviewer and live 1v1 battles</strong></div>
          <div><small>Most prep sites</small><b>Easy to quit after a week</b><span>→</span><strong>XP, streaks and ranks that pull you back daily</strong></div>
        </div>
      </section>

      {/* ── Who it is for + closing CTA ── */}
      <section className="lg-sec lg-end" aria-labelledby="lg-who-title">
        <h2 id="lg-who-title">Built for</h2>
        <ul className="lg-who">
          <li><span aria-hidden="true">🎓</span>Students preparing for campus placements</li>
          <li><span aria-hidden="true">🚀</span>Freshers going for their first tech job</li>
          <li><span aria-hidden="true">🔁</span>Engineers switching to product companies</li>
        </ul>
        <button type="button" className="lg-cta" onClick={toSignin}>Start practicing free</button>
        <p className="lg-fine">Takes 10 seconds. No credit card.</p>
        <p className="lg-fine">Laughs about coding interviews: <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">follow us on Instagram</a></p>
        <p className="lg-fine" style={{ paddingBottom: 56 }}><Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy Policy</Link></p>
      </section>
    </div>
  );
}
// ─── Terms and Privacy ────────────────────────────────────────────────────────
// Shown at /terms and /privacy, also without signing in. Change LEGAL_DATE when the text changes.
const LEGAL_DATE = '28 December 2026';
const CONTACT = 'arena@dsalifesimulator.com';
const LEGAL = {
  terms: {
    title: 'Terms of Use',
    intro: 'These terms apply when you use DSA Life Simulator at dsalifesimulator.com. By creating an account or signing in, you agree to them.',
    sections: [
      ['What the site offers', ['DSA Life Simulator is a place to practice coding interviews: problems, AI mock interviews, code review, battles against other players, and tests that companies can set up.']],
      ['Your account', ['Give a real email address that belongs to you, and keep your sign-in safe.', 'You are responsible for what happens in your account. Tell us if you think somebody else is using it.']],
      ['Playing fair', ['Do not use other accounts or programs to raise your XP, ELO or rank.', 'Do not attack, overload or copy the site, and do not use the code runner for anything except solving problems.', 'Do not post anything illegal, hateful or private about other people.', 'We may remove content, reset scores, or limit or close an account that breaks these rules.']],
      ['Your code and content', ['Your code and answers stay yours. You allow us to store, run, check and show them as far as the site needs it to work.', 'Challenges that you publish in the Hub are visible to other players.']],
      ['AI feedback', ['Interviewers, scores, hints and hiring reports are created by AI and can be wrong. They are for practice only. They are not a real hiring decision and not a promise that you will get a job.']],
      ['Company names', ['Company names are used to describe the style of an interview. Except where a company has set up its own test here, DSA Life Simulator is not connected to or approved by these companies. All names belong to their owners.']],
      ['Company tests', ['If a company invites you to a test, that company sees your result and decides what to do with it. The test page tells you before the start if it is supervised.']],
      ['XP, credits and ranks', ['XP, credits, ranks and badges are part of the game. They have no money value and cannot be exchanged for money.']],
      ['Availability', ['The site is offered as it is. We work to keep it running and correct, but we cannot promise that it is always available or free of errors. Keep your own copy of code that matters to you.']],
      ['Changes', ['We may change the site or these terms. The date at the top shows the latest version.']],
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    intro: 'This page explains what DSA Life Simulator stores about you, why, and who else can see it.',
    sections: [
      ['What we store', [
        'Account: your name, email address and profile picture from Google, GitHub or Microsoft, or your email address if you sign in with a link.',
        'Progress: your onboarding answers, submitted code, attempts, XP, credits, streaks, ranks and battle results.',
        'Interviews: your answers, messages, code and reports, and any job description that you paste in.',
        'Interview checks: how often you left the tab or pasted text during an interview.',
        'Things you publish, such as challenges in the Hub.',
      ]],
      ['Camera and microphone', [
        'In mock interviews the camera is off until you turn it on. While it is on, a small picture is saved about every 30 seconds.',
        'In company tests with camera supervision, a picture is saved about once a minute for the company that invited you.',
        'If you answer by voice, your browser turns your speech into text. Some browsers send the sound to their maker for that. We store the text, not the sound.',
      ]],
      ['Why we use it', ['To run the site, save your progress, check your code, create interview questions and reports, keep the rankings fair, send reminders that you can turn off, and find and fix errors. We do not sell your data.']],
      ['What other players see', ['Rankings and activity lists show your first name with one letter, your picture, country, level, XP, ELO, credits and similar game numbers. They do not show your email address.']],
      ['Companies', ['A company that invites you to a test sees your name, code, score, the checks listed above and, if it uses them, the camera pictures.']],
      ['Services that work for us', [
        'We use outside companies to run parts of the site. Each one gets only what its job needs:',
        'Hosting, sign-in and database: keep the site running and store your account and progress.',
        'AI services: create interview questions, feedback and reports. They receive your interview answers and code.',
        'Code runner: runs the code that you submit.',
        'Error and usage reports: help us find and fix problems. An error report can include a replay of the page.',
        'Profile pictures: a picture is created from your name if you have none.',
        'These services may process data in other countries.',
        'Would you like the names of these companies? Write to us and we will send you the list.',
      ]],
      ['In your browser', ['We use browser storage to keep you signed in and to remember settings, such as your world view.']],
      ['Your choices', ['You can ask for a copy of your data, a correction, or the deletion of your account and data. Write to us from the email address of your account.']],
      ['Changes', ['If this policy changes, the new version appears here with a new date.']],
    ],
  },
};

export function Legal({ page }) {
  const doc = LEGAL[page];
  const other = page === 'terms' ? 'privacy' : 'terms';
  const [copied, setCopied] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); }, [page]);
  // A mailto link does nothing on a computer without a mail app, so there are other ways too.
  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      window.prompt('Copy this address:', CONTACT); // the browser blocked copying
    }
  };
  return (
    <div className="lg-page">
      <main className="lg-legal">
        <BackButton to="/" />
        <h1>{doc.title}</h1>
        <p className="lg-fine">Last updated: {LEGAL_DATE}</p>
        <p>{doc.intro}</p>
        {doc.sections.map(([title, lines]) => (
          <section key={title}>
            <h2>{title}</h2>
            {lines.length === 1 ? <p>{lines[0]}</p> : <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul>}
          </section>
        ))}
        <section>
          <h2>Contact</h2>
          <p>Questions? Write to <b>{CONTACT}</b></p>
          <div className="lg-contact">
            <button type="button" onClick={copyEmail}>{copied ? 'Copied' : 'Copy address'}</button>
            <a href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(CONTACT)}`} target="_blank" rel="noopener noreferrer">Open in Gmail</a>
            <a href={`mailto:${CONTACT}`}>Open mail app</a>
          </div>
          <p>See also our <Link to={`/${other}`}>{LEGAL[other].title}</Link>.</p>
        </section>
      </main>
    </div>
  );
}

export default Login;
