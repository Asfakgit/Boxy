import { useEffect, useRef, useState } from 'react';
import { Lock, Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react';
import { useAdminLock } from '../../context/AdminLockContext';
import { Modal } from '../ui/Modal';

/** Password form shared by the unlock dialog and the locked-page screen. */
export const AdminUnlockForm = ({ onUnlocked, autoFocus = true }) => {
  const { unlock } = useAdminLock();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!autoFocus) return undefined;
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, [autoFocus]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (checking) return;
    setChecking(true);
    setError('');
    const res = await unlock(password);
    setChecking(false);
    if (res.success) {
      setPassword('');
      onUnlocked?.();
    } else {
      setError(res.error);
      setPassword('');
      inputRef.current?.focus();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <label className="block">
        <span className="block text-xs font-medium text-slate-500 dark:text-neutral-400 mb-1.5">Admin password</span>
        <div className="relative">
          <input
            ref={inputRef}
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => { setPassword(e.target.value); if (error) setError(''); }}
            autoComplete="current-password"
            enterKeyHint="go"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'admin-unlock-error' : undefined}
            className={`w-full h-11 pl-3 pr-11 rounded-xl text-sm bg-white dark:bg-neutral-900 border outline-none transition-colors select-text ${
              error
                ? 'border-rose-400 focus:border-rose-500 dark:border-rose-700'
                : 'border-slate-200 dark:border-neutral-800 focus:border-indigo-500'
            }`}
          />
          <button
            type="button"
            onClick={() => setShowPassword(v => !v)}
            className="absolute right-1 top-1 w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </label>

      {error && (
        <p id="admin-unlock-error" role="alert" className="flex items-start gap-2 text-sm text-rose-600 dark:text-rose-400">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      <button
        type="submit"
        disabled={checking || !password}
        className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium transition-colors"
      >
        {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
        {checking ? 'Checking…' : 'Unlock Admin'}
      </button>
      <p className="text-xs text-center text-slate-400 dark:text-neutral-500">Admin locks again after 10 minutes of inactivity.</p>
    </form>
  );
};

/** Dialog opened from the "Admin" menu group. Rendered once in the layout. */
export const AdminUnlockDialog = () => {
  const { promptOpen, closePrompt, completePrompt } = useAdminLock();
  return (
    <Modal isOpen={promptOpen} onClose={closePrompt} title="Unlock Admin" subtitle="Enter the admin password to continue" maxWidth="max-w-sm">
      {promptOpen && <AdminUnlockForm onUnlocked={completePrompt} />}
    </Modal>
  );
};

/** Wraps an admin page: shows the password screen instead of the page while locked. */
export const AdminRoute = ({ children }) => {
  const { isUnlocked } = useAdminLock();
  if (isUnlocked) return children;

  return (
    <div className="max-w-sm mx-auto mt-6 sm:mt-16 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
      <div className="text-center space-y-2">
        <div className="w-11 h-11 mx-auto rounded-xl bg-indigo-50 dark:bg-neutral-900 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Admin area</h2>
        <p className="text-sm text-slate-500 dark:text-neutral-400">This page is locked. Enter the admin password to open it.</p>
      </div>
      <AdminUnlockForm />
    </div>
  );
};
