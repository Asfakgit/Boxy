import { useApp } from '../../context/AppContext';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ICONS = {
  success: <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />,
  error: <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />,
  info: <Info className="w-5 h-5 text-indigo-500 shrink-0" />
};

export const ToastContainer = () => {
  const { toasts, removeToast } = useApp();

  if (!toasts || toasts.length === 0) return null;

  return (
    // Phones: just below the header. Larger screens: bottom-right corner.
    <div className="fixed z-[70] inset-x-3 top-[calc(var(--safe-top)+4rem)] md:inset-x-auto md:top-auto md:right-6 md:bottom-6 md:w-96 flex flex-col gap-2 pointer-events-none">
      {toasts.slice(-3).map((toast) => (
        <div
          key={toast.id}
          role="status"
          onClick={() => removeToast(toast.id)}
          className="pointer-events-auto flex items-center gap-2.5 py-2 pl-3 pr-1.5 md:py-3 md:pl-3.5 md:pr-2 rounded-xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-lg animate-slideIn"
        >
          {ICONS[toast.type] || ICONS.info}
          <p className="flex-1 min-w-0 text-sm text-slate-800 dark:text-neutral-100 leading-snug">{toast.message}</p>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); removeToast(toast.id); }}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
