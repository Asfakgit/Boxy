import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Trash2, Edit3, AlertTriangle, LogOut } from 'lucide-react';
import { Button } from './Button';
import { useBackHandler } from '../../hooks/useBackHandler';

export const ConfirmDialog = ({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  itemName,
  confirmText,
  cancelText = 'Cancel',
  type = 'delete', // 'delete', 'update', 'danger', 'info'
  icon
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);

  useBackHandler(isOpen, () => {
    if (!isSubmitting) onClose();
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    try {
      setIsSubmitting(true);
      if (onConfirm) await onConfirm();
    } catch (e) {
      console.error('Confirmation action error:', e);
    } finally {
      setIsSubmitting(false);
      onClose();
    }
  };

  const isDelete = type === 'delete' || type === 'danger';
  const defaultConfirmText = isDelete ? 'Yes, Delete' : 'Yes, Update';
  const Icon = icon === 'logout' ? LogOut : type === 'danger' ? AlertTriangle : isDelete ? Trash2 : Edit3;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 text-slate-800 dark:text-neutral-100">
      <div
        className="absolute inset-0 bg-black/50 animate-fadeIn"
        onClick={() => { if (!isSubmitting) onClose(); }}
        aria-hidden="true"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        className="relative w-full max-w-sm bg-white dark:bg-neutral-950 rounded-2xl p-5 shadow-xl border border-slate-200 dark:border-neutral-800 animate-scaleIn"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3.5">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
            isDelete
              ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400'
              : 'bg-indigo-50 text-indigo-600 dark:bg-neutral-900 dark:text-indigo-400'
          }`}>
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1 pt-0.5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
            {itemName && (
              <p className="mt-1 text-sm font-medium text-slate-700 dark:text-neutral-200 break-words">{itemName}</p>
            )}
            <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400 leading-relaxed">{message}</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            {cancelText}
          </Button>
          <Button
            type="button"
            variant={isDelete ? 'danger' : 'primary'}
            onClick={handleConfirm}
            isLoading={isSubmitting}
          >
            {confirmText || defaultConfirmText}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
};
