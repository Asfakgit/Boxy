import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AtSign, Ban, CalendarDays, Check, ExternalLink, FolderOpen, KeyRound, Loader2, Mail, Pencil, RefreshCw, Search, Store, Trash2, UserPlus, X } from 'lucide-react';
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
  const [email, setEmail] = useState(user?.email || '');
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
    const payload = { name, email, username };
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
      <Field label="Gmail address" hint="Each Gmail can have only one account.">
        <TextInput required={!user || Boolean(user.email)} type="email" maxLength={100} placeholder="name@gmail.com" value={email} onChange={setEmail} />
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

const SEARCH_FROM = 4; // with fewer users everything is visible at a glance

const FILTERS = [
  { id: 'all', label: 'All', matches: () => true },
  { id: 'on', label: 'Has access', matches: (user) => user.active },
  { id: 'off', label: 'Turned off', matches: (user) => !user.active }
];

const Avatar = ({ name, muted = false }) => (
  <span
    aria-hidden="true"
    className={`w-11 h-11 rounded-xl shrink-0 flex items-center justify-center text-sm font-semibold ${
      muted ? 'bg-slate-200 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400' : 'bg-brand text-white'
    }`}
  >
    {name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}
  </span>
);

const Detail = ({ icon: Icon, children }) => (
  <li className="flex items-center gap-2 min-w-0">
    <Icon className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-neutral-500" aria-hidden="true" />
    <span className="truncate">{children}</span>
  </li>
);

/** Someone waiting for the administrator; `children` are the answer buttons. */
const RequestRow = ({ user, requestedAt, children }) => (
  <li className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div className="flex items-center gap-3 min-w-0">
      <Avatar name={user.name} />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{user.name}</p>
        <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
          Username: {user.username}{user.email && ` · ${user.email}`} · {new Date(requestedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
        </p>
      </div>
    </div>
    <div className="flex items-center gap-2 shrink-0">{children}</div>
  </li>
);

const UserCard = ({ user, sharedWith, onOpen, onAccess, onEdit, onDelete }) => (
  <Card className="transition-colors hover:border-indigo-300 dark:hover:border-indigo-800">
    <div className="flex items-start gap-3">
      <Avatar name={user.name} muted={!user.active} />
      <div className="min-w-0 flex-1">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate" title={user.name}>{user.name}</h3>
        <Badge variant={user.active ? 'success' : 'danger'} className="mt-1">{user.active ? 'Has access' : 'Turned off'}</Badge>
      </div>
    </div>

    <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-neutral-400">
      <Detail icon={AtSign}>Username: {user.username}</Detail>
      <Detail icon={Mail}>{user.email || 'No Gmail added'}</Detail>
      <Detail icon={CalendarDays}>Added {new Date(user.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</Detail>
    </ul>
    {sharedWith.length > 0 && (
      <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">Same sheet as {sharedWith.map(u => u.name).join(', ')}</p>
    )}

    <div className="mt-4 grid grid-cols-2 gap-2">
      <Button size="sm" icon={FolderOpen} onClick={onOpen}>Open data</Button>
      <a
        href={user.sheet.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center gap-1.5 min-h-8 px-3 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-neutral-900 dark:hover:bg-neutral-800 dark:text-neutral-200"
      >
        <ExternalLink className="w-3.5 h-3.5" /> Google Sheet
      </a>
    </div>
    <div className="mt-3 pt-2 -mb-2 -mx-2 flex items-center border-t border-slate-100 dark:border-neutral-800">
      <Button size="sm" variant="ghost" icon={Pencil} onClick={onEdit}>Edit</Button>
      <Button size="sm" variant="ghost" icon={user.active ? Ban : Check} onClick={onAccess}>{user.active ? 'Turn off' : 'Give access'}</Button>
      <Button size="sm" variant="ghost" icon={Trash2} onClick={onDelete} className="ml-auto" title="Delete login" aria-label={`Delete login for ${user.name}`} />
    </div>
  </Card>
);

const EmptyState = ({ onCreate }) => (
  <div className="rounded-2xl border border-dashed border-slate-300 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-6 py-14 text-center">
    <span className="mx-auto w-16 h-16 rounded-2xl bg-brand text-white flex items-center justify-center" aria-hidden="true">
      <Store className="w-7 h-7" strokeWidth={1.8} />
    </span>
    <h3 className="mt-5 text-lg font-semibold text-slate-900 dark:text-white">No users yet</h3>
    <p className="mt-1 mx-auto max-w-sm text-sm text-slate-500 dark:text-neutral-400">
      Add your first company. It gets its own login and its own Google Sheet.
    </p>
    <Button icon={UserPlus} onClick={onCreate} className="mt-5">Add first user</Button>
    <p className="mt-5 mx-auto max-w-sm text-xs text-slate-500 dark:text-neutral-500">
      They can also press <strong>Register</strong> on the sign-in screen. Their request then shows here for you to approve.
    </p>
  </div>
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
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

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
  const companies = approved.filter(u => u.role !== 'Administrator');
  const showTools = companies.length >= SEARCH_FROM;
  const searchText = showTools ? search.trim().toLowerCase() : '';
  const activeFilter = FILTERS.find(f => f.id === (showTools ? filter : 'all'));
  const visible = companies.filter(u =>
    activeFilter.matches(u) && [u.name, u.username, u.email].some(text => text?.toLowerCase().includes(searchText)));

  return (
    <div className="space-y-6">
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
        <Card icon={UserPlus} className="ring-1 ring-amber-400/60 dark:ring-amber-500/40" title={`Waiting for approval (${requests.length})`} subtitle="They cannot sign in until you give access">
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
        <Card icon={KeyRound} className="ring-1 ring-amber-400/60 dark:ring-amber-500/40" title={`Forgot password (${resets.length})`} subtitle="The old password works until you allow the new one">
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

      {users && companies.length === 0 && requests.length === 0 && <EmptyState onCreate={() => setEditing('new')} />}

      {showTools && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="grid grid-cols-3 sm:flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-neutral-900">
            {FILTERS.map(({ id, label, matches }) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={`h-9 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  filter === id
                    ? 'bg-white dark:bg-neutral-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-neutral-400 hover:text-slate-800 dark:hover:text-neutral-200'
                }`}
              >
                {label} ({companies.filter(matches).length})
              </button>
            ))}
          </div>
          <div className="relative sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search users"
              placeholder="Search name, username or Gmail"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-11 pl-9 pr-3 rounded-xl text-sm bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 focus:border-indigo-500 outline-none"
            />
          </div>
        </div>
      )}
      {companies.length > 0 && visible.length === 0 && (
        <p className="py-10 text-center text-sm text-slate-500 dark:text-neutral-400">No users match.</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map(user => (
          <UserCard
            key={user.id}
            user={user}
            sharedWith={approved.filter(u => u.id !== user.id && u.sheet.id === user.sheet.id)}
            onOpen={() => handleOpen(user)}
            onAccess={() => handleAccess(user)}
            onEdit={() => setEditing(user)}
            onDelete={() => handleDelete(user)}
          />
        ))}
      </div>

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
