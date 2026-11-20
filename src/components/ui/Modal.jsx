import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useBackHandler } from '../../hooks/useBackHandler';

/**
 * Dialog window. On phones it opens as a bottom sheet; on larger screens
 * as a centred dialog. Closes with Esc, the X button or Android's back button.
 */
export const Modal = ({ isOpen, onClose, title, subtitle, children, maxWidth = 'max-w-lg', footer }) => {
  useBackHandler(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Rendered at <body> level so page animations/transforms can never trap it
  // underneath the header or the bottom tab bar.
  return createPortal(
    <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center sm:p-4 text-slate-800 dark:text-neutral-100">
      <div className="absolute inset-0 bg-black/50 animate-fadeIn" aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        className={`relative w-full ${maxWidth} max-h-[92dvh] flex flex-col bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden animate-sheetUp sm:animate-scaleIn`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Grab handle (phones) */}
        <div className="sm:hidden flex justify-center pt-2 shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-slate-200 dark:bg-neutral-800" />
        </div>

        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-neutral-800 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 -mr-1.5 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={`px-4 sm:px-5 py-4 overflow-y-auto overscroll-contain flex-1 ${footer ? '' : 'pb-[calc(1rem+var(--safe-bottom))] sm:pb-5'}`}>
          {children}
        </div>

        {footer && (
          <div className="px-4 sm:px-5 pt-3 pb-[calc(0.75rem+var(--safe-bottom))] sm:pb-3 border-t border-slate-100 dark:border-neutral-800 flex justify-end gap-2 flex-wrap shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
