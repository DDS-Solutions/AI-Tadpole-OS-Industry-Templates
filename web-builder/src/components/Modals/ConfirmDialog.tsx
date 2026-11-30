import { useId } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useDialog } from './useDialog';

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
}

interface ConfirmDialogProps extends ConfirmDialogOptions {
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Continue',
  cancelLabel = 'Cancel',
  tone = 'warning',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useDialog(onCancel);
  const id = useId();
  const isDanger = tone === 'danger';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-desc`}
      className="sovereign-dialog sovereign-panel w-[calc(100%-2rem)] max-w-md bg-zinc-900 border-zinc-800 overflow-hidden"
    >
      <div className="p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div
            aria-hidden="true"
            className={`p-2.5 rounded-xl border shrink-0 ${
              isDanger
                ? 'bg-red-950/50 border-red-900/60 text-red-400'
                : 'bg-amber-950/50 border-amber-900/60 text-amber-400'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1.5">
            <h1 id={`${id}-title`} className="text-base font-bold text-white">
              {title}
            </h1>
            <p id={`${id}-desc`} className="text-xs text-zinc-300 leading-relaxed">
              {message}
            </p>
          </div>
        </div>

        <form
          method="dialog"
          onSubmit={event => {
            event.preventDefault();
            onConfirm();
          }}
          className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2.5"
        >
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="focus-sovereign min-h-11 px-4 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-xs font-semibold cursor-pointer transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            className={`focus-sovereign min-h-11 px-5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              isDanger
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-cyber-green hover:bg-cyber-green-light text-zinc-950'
            }`}
          >
            {confirmLabel}
          </button>
        </form>
      </div>
    </dialog>
  );
}
