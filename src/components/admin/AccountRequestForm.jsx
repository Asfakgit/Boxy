import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui/Button';
import { ErrorText, Field, TextInput } from '../ui/FormField';

/**
 * "Register" and "Forgot password?" on the sign-in screen. Both only send a
 * request: nothing changes until the administrator approves it.
 */
export const AccountRequestForm = ({ isReset = false, initialUsername = '', onDone }) => {
  const { sendAccountRequest } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState(initialUsername);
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
    const res = await (isReset
      ? sendAccountRequest('requestPasswordReset', { username, password })
      : sendAccountRequest('requestAccess', { name, email, username, password }));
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
            {isReset ? (
              <>Your new password works once the administrator approves it. Until then, use your old password.</>
            ) : (
              <>You can sign in as <strong>{username.trim()}</strong> once the administrator approves it.</>
            )}
          </p>
        </div>
        <Button onClick={() => onDone(username.trim())} fullWidth>Back to sign in</Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!isReset && (
        <>
          <Field label="Company name" hint="Shown on your bills."><TextInput required maxLength={60} autoCapitalize="words" value={name} onChange={setName} /></Field>
          <Field label="Gmail address" hint="Each Gmail can have only one account.">
            <TextInput required type="email" maxLength={100} autoComplete="email" placeholder="name@gmail.com" value={email} onChange={setEmail} />
          </Field>
        </>
      )}
      <Field label="Username"><TextInput required maxLength={40} value={username} onChange={setUsername} /></Field>
      <Field label={`${isReset ? 'New password' : 'Password'} (at least 6 characters)`}>
        <TextInput required type="password" minLength={6} maxLength={100} autoComplete="new-password" value={password} onChange={setPassword} />
      </Field>
      <Field label="Repeat password">
        <TextInput required type="password" maxLength={100} autoComplete="new-password" value={repeat} onChange={setRepeat} />
      </Field>
      {error && <ErrorText>{error}</ErrorText>}
      <Button type="submit" isLoading={sending} fullWidth>{isReset ? 'Request new password' : 'Request account'}</Button>
      <p className="text-center text-xs text-slate-500 dark:text-neutral-400">
        {isReset ? 'The administrator approves new passwords.' : 'The administrator approves new accounts.'}
      </p>
    </form>
  );
};
