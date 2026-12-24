import { useState } from 'react';
import { KeyRound, LogOut, Moon, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ErrorText, Field, TextInput } from '../components/ui/FormField';
import { Modal } from '../components/ui/Modal';
import { ToastContainer } from '../components/ui/Toast';
import { UserManagement } from './UserManagement';
import logoImg from '../assets/logo.jpeg';

const ChangeLoginForm = ({ onDone }) => {
  const { currentUser, changeCredentials } = useAuth();
  const [username, setUsername] = useState(currentUser.username);
  const [newPassword, setNewPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    const res = await changeCredentials(currentPassword, username, newPassword);
    setSaving(false);
    if (res.success) onDone();
    else setError(res.error);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field label="Username"><TextInput required value={username} onChange={setUsername} /></Field>
      <Field label="New password (leave blank to keep)" hint="At least 6 characters.">
        <TextInput type="password" minLength={6} autoComplete="new-password" value={newPassword} onChange={setNewPassword} />
      </Field>
      <Field label="Current password">
        <TextInput required type="password" autoComplete="current-password" value={currentPassword} onChange={setCurrentPassword} />
      </Field>
      {error && <ErrorText>{error}</ErrorText>}
      <Button type="submit" isLoading={saving} fullWidth>Save</Button>
    </form>
  );
};

/** The administrator's own page: users only, without the POS menu. */
export const AdminPanel = () => {
  const { confirmDialog, closeConfirmDialog, showConfirmDialog, showToast } = useApp();
  const { currentUser, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [changingLogin, setChangingLogin] = useState(false);

  const confirmLogout = () => showConfirmDialog({
    title: 'Log out?',
    message: 'You will need your administrator password to sign in again.',
    type: 'danger',
    icon: 'logout',
    confirmText: 'Log out',
    onConfirm: logout
  });

  return (
    <div className="relative isolate flex flex-col h-dvh overflow-hidden bg-slate-50 dark:bg-black text-slate-800 dark:text-neutral-100">
      {/* Soft brand glow, as on the sign-in screen */}
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div className="absolute -top-40 -left-32 w-96 h-96 rounded-full bg-indigo-400/15 dark:bg-indigo-600/20 blur-3xl" />
        <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-purple-300/20 dark:bg-purple-600/15 blur-3xl" />
      </div>
      <header className="shrink-0 border-b border-slate-200 dark:border-neutral-800 bg-white/80 dark:bg-neutral-950/70 pt-safe px-safe">
        <div className="px-3 sm:px-6">
          <div className="h-16 max-w-6xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img src={logoImg} alt="Ashvo POS" className="w-9 h-9 rounded-xl object-cover shrink-0" />
              <div className="min-w-0">
                <h1 className="text-base font-semibold text-brand leading-tight">Ashvo POS Admin</h1>
                <p className="text-xs text-slate-500 dark:text-neutral-500 truncate">Signed in as {currentUser.username}</p>
              </div>
            </div>
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <Button variant="ghost" icon={theme === 'dark' ? Sun : Moon} onClick={toggleTheme} aria-label="Toggle theme" />
              <Button variant="ghost" icon={KeyRound} onClick={() => setChangingLogin(true)} aria-label="Change login">
                <span className="hidden sm:inline">Change login</span>
              </Button>
              <Button variant="ghost" icon={LogOut} onClick={confirmLogout} aria-label="Log out">
                <span className="hidden sm:inline">Log out</span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-6 py-6 pb-[calc(1.5rem+var(--safe-bottom))]">
        <div className="max-w-6xl mx-auto"><UserManagement /></div>
      </main>

      <Modal isOpen={changingLogin} onClose={() => setChangingLogin(false)} title="Change login" subtitle="Your administrator username and password" maxWidth="max-w-sm">
        <ChangeLoginForm onDone={() => { setChangingLogin(false); showToast('Login changed', 'success'); }} />
      </Modal>
      {confirmDialog && <ConfirmDialog isOpen onClose={closeConfirmDialog} {...confirmDialog} />}
      <ToastContainer />
    </div>
  );
};
