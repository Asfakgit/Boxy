import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ban, Check, ExternalLink, FolderOpen, Loader2, Pencil, RefreshCw, Trash2, UserPlus, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ErrorText, Field, SelectInput, TextInput } from '../components/ui/FormField';
import { Modal } from '../components/ui/Modal';
import { onAppResume } from '../utils/nativeBridge';

/** Which Google Sheet a user works in. `value` is { mode, url }. */
const SheetChoice = ({ value, onChange, canKeep = false }) => (
  <>
    <Field
      label="Google Sheet"
      hint={canKeep && value.mode !== 'keep' ? 'Existing records stay in the old sheet. Make sure their device has synced first.' : undefined}
    >
      <SelectInput value={value.mode} onChange={(mode) => onChange({ ...value, mode })}>
        {canKeep && <option value="keep">Keep current sheet</option>}
        <option value="new">Create a new sheet</option>
        <option value="link">Use an existing sheet</option>
      </SelectInput>
    </Field>
    {value.mode === 'link' && (
      <Field label="Google Sheet link" hint="Share it as Editor with the Google account that runs the Apps Script. Users with the same sheet share all data.">
        <TextInput required value={value.url} onChange={(url) => onChange({ ...value, url })} placeholder="https://docs.google.com/spreadsheets/d/…" />
      </Field>
    )}
  </>
);

/** Add or edit a login. `user` is null when adding. */
const UserForm = ({ user, onSaved, onCancel }) => {
  const { manageUsers } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [password, setPassword] = useState('');
  const [sheet, setSheet] = useState({ mode: user ? 'keep' : 'new', url: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    const payload = { name, username };
    if (password) payload.password = password;
    if (sheet.mode !== 'keep') payload.sheet = sheet;
    try {
      await manageUsers(user ? 'updateUser' : 'createUser', user ? { ...payload, id: user.id } : payload);
      onSaved(user ? 'User updated' : `Login created for ${name.trim()}`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field label="Name" hint={user ? undefined : 'Shown on their bills until they change it in Settings.'}>
        <TextInput required autoCapitalize="words" value={name} onChange={setName} />
      </Field>
      <Field label="Username"><TextInput required value={username} onChange={setUsername} /></Field>

      <Field
        label={user ? 'New password (leave blank to keep)' : 'Password'}
        hint={user ? 'A new password signs them out on every device.' : 'At least 6 characters. Write it down: it cannot be shown again.'}
      >
        <TextInput required={!user} minLength={6} value={password} onChange={setPassword} />
      </Field>
      <SheetChoice value={sheet} onChange={setSheet} canKeep={Boolean(user)} />

      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="secondary" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="submit" isLoading={saving}>{user ? 'Save' : 'Create login'}</Button>
      </div>
    </form>
  );
};

/** Give access to someone who signed up on the login screen. */
const ApproveForm = ({ user, onSaved, onCancel }) => {
  const { manageUsers } = useAuth();
  const [sheet, setSheet] = useState({ mode: 'new', url: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await manageUsers('approveUser', { id: user.id, sheet });
      onSaved(`${user.name} can now sign in`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-sm text-slate-600 dark:text-neutral-300">
        <strong>{user.name}</strong> will sign in as <strong>{user.username}</strong> with the password they chose.
      </p>
      <SheetChoice value={sheet} onChange={setSheet} />
      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="secondary" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="submit" icon={Check} isLoading={saving}>Give access</Button>
      </div>
    </form>
  );
};

/** Someone waiting for the administrator; `children` are the answer buttons. */
const RequestRow = ({ user, requestedAt, children }) => (
  <li className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div className="min-w-0">
      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{user.name}</p>
      <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
        Username: {user.username} · {new Date(requestedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
      </p>
    </div>
    <div className="flex items-center gap-2">{children}</div>
  </li>
);

export const UserManagement = () => {
  const { showToast, showConfirmDialog } = useApp();
  const { manageUsers, openUserSheet } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | user
  const [approving, setApproving] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadUsers = useCallback(() =>
    manageUsers('listUsers')
      .then(list => { setUsers(list); setError(''); })
      .catch(err => setError(err.message)), [manageUsers]);

  // Load now, and again when coming back to this tab (new requests may be waiting).
  useEffect(() => {
    loadUsers();
    return onAppResume(loadUsers);
  }, [loadUsers]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadUsers();
    setRefreshing(false);
  };

  // Reload before closing, so the list never shows a request that was just handled.
  const handleSaved = async (message) => {
    await loadUsers();
    setEditing(null);
    setApproving(null);
    showToast(message, 'success');
  };

  const handleOpen = (user) => {
    navigate('/');
    openUserSheet(user);
  };

  const runAction = async (action, payload, message) => {
    try {
      await manageUsers(action, payload);
      await loadUsers();
      showToast(message, 'success');
    } catch (err) {
      showToast(err.message, 'error');
      loadUsers();
    }
  };

  const handleAccess = (user) => {
    const change = (active, message) =>
      runAction('updateUser', { id: user.id, name: user.name, username: user.username, active }, message);
    if (!user.active) {
      change(true, `${user.name} can sign in again`);
      return;
    }
    showConfirmDialog({
      title: 'Turn off access?',
      message: `${user.name} will be signed out on every device and cannot sign in until you allow it again. Nothing is deleted.`,
      type: 'danger',
      confirmText: 'Turn off',
      onConfirm: () => change(false, `${user.name} can no longer sign in`)
    });
  };

  const handleDelete = (user) => showConfirmDialog({
    title: user.pending ? 'Reject this request?' : 'Delete this login?',
    message: user.pending
      ? `${user.name} will not get access. They can send a new request later.`
      : `${user.name} will be signed out and can no longer sign in. Their Google Sheet and its data are kept.`,
    itemName: user.username,
    type: 'delete',
    confirmText: user.pending ? 'Reject' : undefined,
    onConfirm: () => runAction('deleteUser', { id: user.id }, user.pending ? 'Request rejected' : 'Login deleted')
  });

  const answerReset = (user, approve) => runAction(
    'answerPasswordReset',
    { id: user.id, approve },
    approve ? `${user.name} can sign in with the new password` : 'Request rejected'
  );

  const handleApproveReset = (user) => showConfirmDialog({
    title: 'Allow this new password?',
    message: `Ask ${user.name} first if they sent this request. The new password replaces the old one, and they are signed out on every device.`,
    type: 'danger',
    confirmText: 'Allow',
    onConfirm: () => answerReset(user, true)
  });

  const requests = (users || []).filter(u => u.pending);
  const resets = (users || []).filter(u => u.resetRequestedAt);
  const approved = (users || []).filter(u => !u.pending);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white">Users</h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400">Decide who can use Ashvo POS. Each user works in their own Google Sheet.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" icon={RefreshCw} onClick={handleRefresh} isLoading={refreshing} aria-label="Refresh list" />
          <Button icon={UserPlus} onClick={() => setEditing('new')}>Create new user</Button>
        </div>
      </div>

      {error && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ErrorText>{error}</ErrorText>
            <Button variant="secondary" size="sm" onClick={loadUsers}>Try again</Button>
          </div>
        </Card>
      )}
      {!users && !error && (
        <div className="flex justify-center py-16 text-slate-400"><Loader2 className="w-6 h-6 animate-spin" /></div>
      )}

      {requests.length > 0 && (
        <Card title={`Waiting for approval (${requests.length})`} subtitle="They cannot sign in until you give access">
          <ul className="divide-y divide-slate-100 dark:divide-neutral-800 -my-3">
            {requests.map(user => (
              <RequestRow key={user.id} user={user} requestedAt={user.createdAt}>
                <Button size="sm" icon={Check} onClick={() => setApproving(user)}>Give access</Button>
                <Button size="sm" variant="secondary" icon={X} onClick={() => handleDelete(user)}>Reject</Button>
              </RequestRow>
            ))}
          </ul>
        </Card>
      )}

      {resets.length > 0 && (
        <Card title={`Forgot password (${resets.length})`} subtitle="The old password works until you allow the new one">
          <ul className="divide-y divide-slate-100 dark:divide-neutral-800 -my-3">
            {resets.map(user => (
              <RequestRow key={user.id} user={user} requestedAt={user.resetRequestedAt}>
                <Button size="sm" icon={Check} onClick={() => handleApproveReset(user)}>Allow</Button>
                <Button size="sm" variant="secondary" icon={X} onClick={() => answerReset(user, false)}>Reject</Button>
              </RequestRow>
            ))}
          </ul>
        </Card>
      )}

      {approved.map(user => {
        const isAdminUser = user.role === 'Administrator';
        const sharedWith = approved.filter(u => u.id !== user.id && u.sheet.id === user.sheet.id);
        return (
          <Card key={user.id}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{user.name}</p>
                  {isAdminUser && <Badge variant="info">Administrator</Badge>}
                  {!isAdminUser && <Badge variant={user.active ? 'success' : 'danger'}>{user.active ? 'Has access' : 'Turned off'}</Badge>}
                </div>
                <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">Username: {user.username}</p>
                {sharedWith.length > 0 && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">Same sheet as {sharedWith.map(u => u.name).join(', ')}</p>
                )}
              </div>
              {!isAdminUser && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="secondary" icon={user.active ? Ban : Check} onClick={() => handleAccess(user)}>
                    {user.active ? 'Turn off' : 'Give access'}
                  </Button>
                  <Button size="sm" variant="secondary" icon={FolderOpen} onClick={() => handleOpen(user)}>Open data</Button>
                  <a
                    href={user.sheet.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-8 px-3 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-neutral-900 dark:hover:bg-neutral-800 dark:text-neutral-200"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Sheet
                  </a>
                  <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditing(user)}>Edit</Button>
                  <Button size="sm" variant="ghost" icon={Trash2} onClick={() => handleDelete(user)} title="Delete login" aria-label={`Delete login for ${user.name}`} />
                </div>
              )}
            </div>
          </Card>
        );
      })}

      <Modal isOpen={Boolean(editing)} onClose={() => setEditing(null)} title={editing === 'new' ? 'Create new user' : 'Edit user'}>
        {editing && (
          <UserForm user={editing === 'new' ? null : editing} onSaved={handleSaved} onCancel={() => setEditing(null)} />
        )}
      </Modal>
      <Modal isOpen={Boolean(approving)} onClose={() => setApproving(null)} title="Give access">
        {approving && <ApproveForm user={approving} onSaved={handleSaved} onCancel={() => setApproving(null)} />}
      </Modal>
    </div>
  );
};
