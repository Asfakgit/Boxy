import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import { useBackHandler } from '../hooks/useBackHandler';
import { exitApp, isNative } from '../utils/nativeBridge';
import { AdminSetupDialog } from '../components/admin/AdminSetupDialog';
import { AccountRequestForm } from '../components/admin/AccountRequestForm';
import { Modal } from '../components/ui/Modal';
import logoImg from '../assets/logo.jpeg';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowRight,
  Loader2,
  Sun,
  Moon
} from 'lucide-react';

// Timings for the sign-in sequence (ms).
const SUCCESS_HOLD = 450;
const EXIT_DURATION = 300;

// Small staggered fade-up for each block of the card.
const stagger = (index) => ({ animationDelay: `${120 + index * 70}ms` });

const CheckMark = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" className="animate-drawCheck" />
  </svg>
);

// Resetting a forgotten administrator login is rare, so the screen has no link to
// it: open /admin?setup instead.
const setupFromAddress = () => (new URLSearchParams(window.location.search).has('setup') ? 'setup' : null);

const TABS = [
  { id: 'signin', label: 'Sign in' },
  { id: 'register', label: 'Register' }
];

export const Login = () => {
  const { authenticate, startSession, notice } = useAuth();
  const { data } = useApp();
  const { theme, toggleTheme } = useTheme();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(notice);
  const [errorKey, setErrorKey] = useState(0);
  // idle → loading → success → leaving  (or back to idle on error)
  const [status, setStatus] = useState('idle');
  const [tab, setTab] = useState('signin'); // 'signin' | 'register'
  const [dialog, setDialog] = useState(setupFromAddress); // null | 'setup' | 'forgot'
  const timers = useRef([]);

  const logoSrc = data?.settings?.logo || logoImg;
  const companyName = data?.settings?.companyName || 'Ashvo POS';
  const busy = status !== 'idle';

  // Back button: return from Register, otherwise close the app.
  useBackHandler(true, tab === 'register' ? () => setTab('signin') : exitApp);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Open the setup window once, not again after the next sign-out.
  useEffect(() => {
    if (window.location.search) window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);

  const later = (fn, ms) => {
    timers.current.push(setTimeout(fn, ms));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;

    setError('');
    setStatus('loading');
    document.activeElement?.blur?.(); // close the on-screen keyboard

    const res = await authenticate(username, password);
    if (!res.success) {
      setStatus('idle');
      setError(res.error);
      setErrorKey(k => k + 1);
      if (res.needsSetup) setDialog('setup');
      return;
    }
    setStatus('success');
    later(() => setStatus('leaving'), SUCCESS_HOLD);
    later(() => startSession(res.session), SUCCESS_HOLD + EXIT_DURATION);
  };

  const returnToSignIn = (requestedUsername) => {
    setUsername(requestedUsername);
    setPassword('');
    setError('');
    setDialog(null);
    setTab('signin');
  };

  const inputClass =
    'w-full h-12 pl-11 pr-4 text-[15px] rounded-xl border bg-slate-50 dark:bg-neutral-900 ' +
    'border-slate-200 dark:border-neutral-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-neutral-500 ' +
    'outline-none transition-[border-color,box-shadow,background-color] duration-200 ' +
    'focus:border-indigo-500 focus:bg-white dark:focus:bg-neutral-950 focus:ring-4 focus:ring-indigo-500/15 disabled:opacity-60';

  const iconClass =
    'absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-slate-400 transition-colors duration-200 ' +
    'group-focus-within:text-indigo-500 pointer-events-none';

  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-slate-50 dark:bg-black text-slate-900 dark:text-white select-none">
      {/* Animated background */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -top-32 -left-24 w-80 h-80 rounded-full bg-indigo-400/25 dark:bg-indigo-600/30 blur-3xl animate-drift" />
        <div className="absolute top-1/3 -right-28 w-80 h-80 rounded-full bg-purple-300/30 dark:bg-purple-600/25 blur-3xl animate-drift" style={{ animationDelay: '-6s' }} />
        <div className="absolute -bottom-32 left-1/4 w-96 h-96 rounded-full bg-brand-cyan/15 dark:bg-brand-cyan/10 blur-3xl animate-drift" style={{ animationDelay: '-12s' }} />
        <div
          className="absolute inset-0 opacity-[0.35] dark:opacity-20"
          style={{
            backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)',
            backgroundSize: '22px 22px',
            color: theme === 'dark' ? '#404040' : '#cbd5e1',
            maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
            WebkitMaskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)'
          }}
        />
      </div>

      {/* Theme toggle */}
      <div className="absolute top-0 right-0 pt-safe pr-safe z-10">
        <button
          type="button"
          onClick={toggleTheme}
          className="m-3 sm:m-5 w-10 h-10 rounded-xl flex items-center justify-center bg-white/80 dark:bg-neutral-900/80 border border-slate-200 dark:border-neutral-800 text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white transition-colors animate-fadeIn"
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
        </button>
      </div>

      {/* Content */}
      <main className="relative min-h-dvh flex flex-col items-center justify-center px-5 pt-safe pb-safe">
        <div className={`w-full max-w-sm py-10 ${status === 'leaving' ? 'animate-loginExit' : ''}`}>
          {/* Brand */}
          <div className="flex flex-col items-center text-center mb-7">
            <div className="animate-floatY">
              <div className="rounded-2xl animate-pop">
                <img
                  src={logoSrc}
                  alt="Company logo"
                  className="w-20 h-20 rounded-2xl object-cover shadow-lg shadow-indigo-500/10 animate-ringPulse"
                  draggable="false"
                />
              </div>
            </div>
            <h1 className="mt-5 text-2xl font-semibold tracking-tight animate-fadeUp" style={stagger(0)}>
              {tab === 'register' ? 'Create an account' : 'Welcome back'}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400 animate-fadeUp" style={stagger(1)}>
              {tab === 'register' ? 'Use Ashvo POS for your company' : `Sign in to ${companyName}`}
            </p>
          </div>

          {/* Card */}
          <div
            key={errorKey}
            className={`rounded-2xl border border-slate-200 dark:border-neutral-800 bg-white/90 dark:bg-neutral-950/90 backdrop-blur-sm glow-brand p-5 sm:p-6 ${
              errorKey > 0 ? 'animate-shake' : 'animate-fadeUp'
            }`}
            style={errorKey > 0 ? undefined : stagger(1)}
          >
            <div role="tablist" className="mb-5 grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-neutral-900">
              {TABS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  disabled={busy}
                  onClick={() => { setTab(id); setError(''); }}
                  className={`h-10 rounded-lg text-sm font-medium transition-colors ${
                    tab === id
                      ? 'bg-white dark:bg-neutral-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-neutral-400 hover:text-slate-800 dark:hover:text-neutral-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === 'register' && <AccountRequestForm onDone={returnToSignIn} />}

            {tab === 'signin' && error && (
              <div
                role="alert"
                className="mb-4 flex items-center gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-3 text-sm text-rose-700 dark:text-rose-300 animate-slideIn"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {tab === 'signin' && <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className={errorKey > 0 ? '' : 'animate-fadeUp'} style={errorKey > 0 ? undefined : stagger(2)}>
                <label htmlFor="login-username" className="block text-sm font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                  Username
                </label>
                <div className="relative group">
                  <User className={iconClass} />
                  <input
                    id="login-username"
                    type="text"
                    required
                    autoFocus={!isNative()}
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    disabled={busy}
                    value={username}
                    onChange={(e) => { setUsername(e.target.value); if (error) setError(''); }}
                    placeholder="Enter your username"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className={errorKey > 0 ? '' : 'animate-fadeUp'} style={errorKey > 0 ? undefined : stagger(3)}>
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                  Password
                </label>
                <div className="relative group">
                  <Lock className={iconClass} />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    enterKeyHint="go"
                    disabled={busy}
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); if (error) setError(''); }}
                    placeholder="Enter your password"
                    className={`${inputClass} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-neutral-200 transition-colors"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                  </button>
                </div>
                <div className="mt-2 text-right">
                  <button
                    type="button"
                    onClick={() => setDialog('forgot')}
                    disabled={busy}
                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>

              <div className={errorKey > 0 ? 'pt-1' : 'pt-1 animate-fadeUp'} style={errorKey > 0 ? undefined : stagger(4)}>
                <button
                  type="submit"
                  disabled={busy || !username.trim() || !password}
                  className={`group relative w-full h-12 rounded-xl font-medium text-[15px] text-white flex items-center justify-center gap-2 transition-all duration-300 active:scale-[0.98] disabled:cursor-not-allowed ${
                    status === 'success' || status === 'leaving'
                      ? 'bg-emerald-600'
                      : 'bg-brand disabled:opacity-60'
                  }`}
                >
                  {status === 'loading' && (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Signing in…</span>
                    </>
                  )}
                  {(status === 'success' || status === 'leaving') && (
                    <>
                      <CheckMark />
                      <span className="animate-fadeIn">Welcome!</span>
                    </>
                  )}
                  {status === 'idle' && (
                    <>
                      <span>Sign in</span>
                      <ArrowRight className="w-[18px] h-[18px] transition-transform duration-200 group-hover:translate-x-0.5 group-disabled:translate-x-0" />
                    </>
                  )}
                </button>
              </div>
            </form>}
          </div>

          <p className="mt-6 text-center text-xs text-slate-400 dark:text-neutral-500 animate-fadeIn" style={{ animationDelay: '500ms' }}>
            Ashvo POS
          </p>
        </div>
      </main>

      <AdminSetupDialog isOpen={dialog === 'setup'} onClose={() => setDialog(null)} />
      <Modal isOpen={dialog === 'forgot'} onClose={() => setDialog(null)} title="Forgot password" subtitle="Choose a new password" maxWidth="max-w-sm">
        <AccountRequestForm isReset initialUsername={username} onDone={returnToSignIn} />
      </Modal>
    </div>
  );
};
