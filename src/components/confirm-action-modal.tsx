import { useEffect } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';

export interface ConfirmActionModalProps {
  /** Controla a visibilidade do diálogo */
  isOpen: boolean;
  /** Título objetivo da confirmação */
  title: string;
  /** Descrição clara do que será alterado, enviado ou excluído */
  description: string;
  /** Detalhes estruturados dos dados afetados pela operação */
  details?: Array<{ label: string; value: string }>;
  /** Texto do botão de confirmação */
  confirmLabel: string;
  /** Estilo semântico da ação (destrutiva em vermelho ou padrão em azul) */
  tone?: 'primary' | 'danger';
  /** Indica execução em andamento */
  isLoading?: boolean;
  /** Callback ao cancelar a operação */
  onCancel: () => void;
  /** Callback ao confirmar explicitamente a operação */
  onConfirm: () => void;
}

/**
 * Diálogo obrigatório de confirmação explícita antes de qualquer operação
 * que cria, altera, exclui ou envia dados nas integrações do Google Workspace.
 */
export function ConfirmActionModal({
  isOpen,
  title,
  description,
  details = [],
  confirmLabel,
  tone = 'primary',
  isLoading = false,
  onCancel,
  onConfirm,
}: ConfirmActionModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-action-title"
      aria-describedby="confirm-action-desc"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
        onClick={() => {
          if (!isLoading) onCancel();
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2.5">
            {tone === 'danger' && (
              <AlertTriangle
                className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0"
                aria-hidden="true"
              />
            )}
            <h3
              id="confirm-action-title"
              className="font-display text-base font-semibold text-[var(--text-primary)]"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={onCancel}
            aria-label="Fechar confirmação"
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p
            id="confirm-action-desc"
            className="text-sm text-[var(--text-secondary)] leading-relaxed"
          >
            {description}
          </p>

          {details.length > 0 && (
            <dl className="rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] text-xs">
              {details.map((item) => (
                <div
                  key={item.label}
                  className="flex items-start justify-between gap-4 px-3.5 py-2.5"
                >
                  <dt className="text-[var(--text-muted)] shrink-0">{item.label}</dt>
                  <dd className="text-[var(--text-primary)] font-medium text-right break-all">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40">
          <button
            type="button"
            disabled={isLoading}
            onClick={onCancel}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 ${
              tone === 'danger'
                ? 'bg-red-600 hover:bg-red-700 focus-visible:ring-red-500'
                : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] focus-visible:ring-blue-500'
            }`}
          >
            {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
