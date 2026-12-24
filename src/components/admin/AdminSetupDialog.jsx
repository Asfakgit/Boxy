import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui/Button';
import { ErrorText, Field, TextInput } from '../ui/FormField';
import { Modal } from '../ui/Modal';

/**
 * Creates the administrator login, or resets a forgotten one. Needs the one-time
 * code printed by setupAdmin in the Apps Script editor.
 */
export const AdminSetupDialog = ({ isOpen, onClose }) => {
  const { createAdministrator, startSession } = useAuth();
  const [code, setCode] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    const res = await createAdministrator(code, username, password);
    setSaving(false);
    if (res.success) startSession(res.session);
    else setError(res.error);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Administrator setup" subtitle="Create or reset the administrator login" maxWidth="max-w-sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-slate-500 dark:text-neutral-400">
          In the Google Apps Script editor, run <strong>setupAdmin</strong> and copy the setup code it shows. The code works once, for 30 minutes.
        </p>
        <Field label="Setup code"><TextInput required value={code} onChange={setCode} placeholder="XXXX-XXXX" /></Field>
        <Field label="Administrator username"><TextInput required value={username} onChange={setUsername} /></Field>
        <Field label="Password (at least 6 characters)">
          <TextInput required type="password" minLength={6} autoComplete="new-password" value={password} onChange={setPassword} />
        </Field>
        {error && <ErrorText>{error}</ErrorText>}
        <Button type="submit" isLoading={saving} fullWidth>Create administrator</Button>
      </form>
    </Modal>
  );
};
