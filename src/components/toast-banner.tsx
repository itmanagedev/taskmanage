import { RotateCcw, X } from 'lucide-react';
import { ToastFeedback } from '@/src/hooks/use-tasks';

export interface ToastBannerProps {
  /** Dados da notificação ativa */
  toast: ToastFeedback | null;
  /** Callback para desfazer exclusão de tarefa */
  onUndo: () => void;
  /** Callback para fechar o aviso manualmente */
  onDismiss: () => void;
}

/**
 * Notificação discreta para feedback imediato de ações e opção de desfazer exclusão.
 */
export function ToastBanner({ toast, onUndo, onDismiss }: ToastBannerProps) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg bg-slate-900 text-slate-50 dark:bg-slate-100 dark:text-slate-900 px-4 py-3 shadow-lg border border-slate-800 dark:border-slate-300 max-w-sm"
    >
      <span className="text-sm font-medium">{toast.message}</span>
      {toast.undoTask && (
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400 dark:text-blue-700 hover:underline whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded px-1 py-0.5"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Desfazer
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Fechar aviso"
        className="text-slate-400 hover:text-slate-200 dark:text-slate-500 dark:hover:text-slate-900 transition-colors p-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}
