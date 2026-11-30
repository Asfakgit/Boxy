import { useState } from 'react';
import { CheckCircle2, Download, MessageCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { saveFile, openExternal } from '../../utils/nativeBridge';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
const PASTE_KEYS = isMac ? '⌘ + V' : 'Ctrl + V';

const copyImage = async (blob) => {
  if (!navigator.clipboard?.write || !window.ClipboardItem) return false;
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch (err) {
    console.warn('Could not copy bill image:', err);
    return false;
  }
};

/**
 * Desktop WhatsApp Web sharing. A WhatsApp link can only pre-fill text, so the
 * bill image is copied and the user pastes it into the chat that opens.
 * `share` is the result of shareBillAsPNGViaWhatsApp with needsDesktopStep.
 */
export const WhatsAppShareDialog = ({ share, onClose }) => {
  // 'idle' | 'copied' | 'downloaded'
  const [status, setStatus] = useState('idle');

  const handleClose = () => {
    setStatus('idle');
    onClose();
  };

  const handleOpenWhatsApp = async () => {
    // Copy first, while the click still counts as a user action.
    const copied = await copyImage(share.blob);
    if (!copied) await saveFile(share.blob, share.filename, 'image/png');
    setStatus(copied ? 'copied' : 'downloaded');
    openExternal(share.whatsappUrl);
  };

  const handleDownload = () => saveFile(share.blob, share.filename, 'image/png');

  const steps = [
    { text: <>Click <b>Copy bill & open WhatsApp</b>. {share?.hasPhone ? <>{share.customerName || 'The customer'}’s chat</> : 'WhatsApp'} opens with a greeting typed in.</> },
    status === 'downloaded'
      ? { text: <>Click the <b>📎 attach</b> button and choose the downloaded bill <b>{share?.filename}</b>.</> }
      : { text: <>In the chat, press <kbd className="px-1.5 py-0.5 rounded-md border border-slate-300 dark:border-neutral-700 bg-slate-50 dark:bg-neutral-900 font-mono text-xs">{PASTE_KEYS}</kbd> to paste the bill image.</> },
    { text: <>Press <b>Enter</b> to send.</> }
  ];
  if (!share?.hasPhone) {
    steps.splice(1, 0, { text: <>Choose the customer’s chat (no phone number is saved for this customer).</> });
  }

  return (
    <Modal
      isOpen={Boolean(share)}
      onClose={handleClose}
      title="Send bill on WhatsApp"
      subtitle="WhatsApp Web needs you to paste the image yourself"
      maxWidth="max-w-md"
    >
      {share && (
        <div className="space-y-4">
          <div className="rounded-xl bg-slate-100 dark:bg-neutral-900 p-2 flex justify-center">
            <img src={share.dataUrl} alt="Bill preview" className="max-h-64 w-auto object-contain rounded-lg shadow-sm" />
          </div>

          <ol className="space-y-2">
            {steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm text-slate-600 dark:text-neutral-300">
                <span className="w-6 h-6 shrink-0 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 text-xs font-semibold flex items-center justify-center">
                  {i + 1}
                </span>
                <span className="pt-0.5">{step.text}</span>
              </li>
            ))}
          </ol>

          {status !== 'idle' && (
            <p role="status" className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {status === 'copied'
                ? `Bill copied. Now press ${PASTE_KEYS} in the WhatsApp chat.`
                : 'Bill image downloaded. Attach it in the WhatsApp chat.'}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-neutral-800 text-sm font-medium text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-neutral-900"
            >
              <Download className="w-4 h-4" /> Download
            </button>
            <button
              type="button"
              onClick={handleOpenWhatsApp}
              className="flex-1 h-11 px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              <MessageCircle className="w-4 h-4" />
              {status === 'idle' ? 'Copy bill & open WhatsApp' : 'Copy again & open WhatsApp'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
};
