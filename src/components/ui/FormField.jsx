import { AlertCircle } from 'lucide-react';

const INPUT_CLASS =
  'w-full h-11 px-3 rounded-xl text-sm bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 focus:border-indigo-500 outline-none select-text';

export const Field = ({ label, hint, children }) => (
  <label className="block">
    <span className="block text-xs font-medium text-slate-600 dark:text-neutral-400 mb-1.5">{label}</span>
    {children}
    {hint && <span className="block text-xs text-slate-400 dark:text-neutral-500 mt-1">{hint}</span>}
  </label>
);

/** Text input for names, logins and codes: no auto-correct or auto-capitals. */
export const TextInput = ({ onChange, ...props }) => (
  <input
    autoCapitalize="none"
    autoCorrect="off"
    autoComplete="off"
    spellCheck={false}
    {...props}
    onChange={(e) => onChange(e.target.value)}
    className={INPUT_CLASS}
  />
);

export const SelectInput = ({ onChange, children, ...props }) => (
  <select {...props} onChange={(e) => onChange(e.target.value)} className={INPUT_CLASS}>{children}</select>
);

export const ErrorText = ({ children }) => (
  <p role="alert" className="flex items-start gap-2 text-sm text-rose-600 dark:text-rose-400">
    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
    <span>{children}</span>
  </p>
);
