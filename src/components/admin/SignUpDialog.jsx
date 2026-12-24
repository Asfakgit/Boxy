import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui/Button';
import { ErrorText, Field, TextInput } from '../ui/FormField';
import { Modal } from '../ui/Modal';

/** "Create new user" on the login screen. The administrator must approve it. */
const SignUpForm = ({ onClose }) => {
  const { requestAccess } = useAuth();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (sending) return;
    if (password !== repeat) {
      setError('The two passwords are not the same.');
      return;
    }
    setSending(true);
    setError('');
    const res = await requestAccess(name, username, password);
    setSending(false);
    if (res.success) setSent(true);
    else setError(res.error);
  };

  if (sent) {
    return (
      <div className="text-center space-y-4 py-2">
        <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500" />
        <div>
          <p className="font-semibold">Request sent</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400">
            You can sign in as <strong>{username.trim()}</strong> once the administrator approves it.
          </p>
        </div>
        <Button onClick={onClose} fullWidth>Back to sign in</Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field label="Company name" hint="Shown on your bills."><TextInput required maxLength={60} autoCapitalize="words" value={name} onChange={setName} /></Field>
      <Field label="Username"><TextInput required maxLength={40} value={username} onChange={setUsername} /></Field>
      <Field label="Password (at least 6 characters)">
        <TextInput required type="password" minLength={6} maxLength={100} autoComplete="new-password" value={password} onChange={setPassword} />
      </Field>
      <Field label="Repeat password">
        <TextInput required type="password" maxLength={100} autoComplete="new-password" value={repeat} onChange={setRepeat} />
      </Field>
      {error && <ErrorText>{error}</ErrorText>}
      <Button type="submit" isLoading={sending} fullWidth>Send request</Button>
    </form>
  );
};

export const SignUpDialog = ({ isOpen, onClose }) => (
  <Modal isOpen={isOpen} onClose={onClose} title="Create new user" subtitle="The administrator approves new users" maxWidth="max-w-sm">
    <SignUpForm onClose={onClose} />
  </Modal>
);
