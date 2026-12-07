import { FormEvent, useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  Task,
  TaskFormValues,
  TaskPriority,
  TaskStatus,
} from '@/src/types/task';
import { TaskCommentsSection } from '@/src/components/task-comments-section';
import { addDaysISO, getTodayISO } from '@/src/utils/date-utils';

export interface TaskModalProps {
  /** Controla se o modal está aberto */
  isOpen: boolean;
  /** Tarefa existente para edição, ou null para criação */
  editingTask: Task | null;
  /** Status inicial sugerido ao criar uma nova tarefa */
  initialStatus: TaskStatus;
  /** Data inicial sugerida ao criar uma nova tarefa */
  initialDueDate: string;
  /** Callback para fechar o modal */
  onClose: () => void;
  /** Callback ao confirmar criação ou edição */
  onSubmit: (values: TaskFormValues, existingId?: string) => void;
  /** Callback para excluir tarefa em edição */
  onDelete?: (id: string) => void;
  /** Callback para adicionar comentário diretamente no modal de edição */
  onAddComment: (taskId: string, content: string) => void;
  /** Callback para editar comentário diretamente no modal de edição */
  onUpdateComment: (taskId: string, commentId: string, content: string) => void;
  /** Callback para remover comentário diretamente no modal de edição */
  onDeleteComment: (taskId: string, commentId: string) => void;
}

/**
 * Modal acessível e responsivo para criar ou editar uma tarefa
 * com seleção rápida de data, status e prioridade.
 */
export function TaskModal({
  isOpen,
  editingTask,
  initialStatus,
  initialDueDate,
  onClose,
  onSubmit,
  onDelete,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
}: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>(TaskStatus.TODO);
  const [dueDate, setDueDate] = useState<string>(getTodayISO());
  const [priority, setPriority] = useState<TaskPriority>(TaskPriority.MEDIUM);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Sincroniza os campos do formulário somente ao abrir o modal ou trocar a tarefa editada
  const editingTaskId = editingTask?.id ?? null;
  useEffect(() => {
    if (!isOpen) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setStatus(editingTask.status);
      setDueDate(editingTask.dueDate);
      setPriority(editingTask.priority);
    } else {
      setTitle('');
      setDescription('');
      setStatus(initialStatus);
      setDueDate(initialDueDate || getTodayISO());
      setPriority(TaskPriority.MEDIUM);
    }
    setValidationError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingTaskId, initialStatus, initialDueDate]);

  // Fecha o modal com a tecla Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const todayISO = getTodayISO();
  const tomorrowISO = addDaysISO(todayISO, 1);
  const nextWeekISO = addDaysISO(todayISO, 7);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setValidationError('Informe um título para a atividade.');
      return;
    }
    if (!dueDate) {
      setValidationError('Selecione uma data para a atividade.');
      return;
    }

    onSubmit(
      {
        title: title.trim(),
        description: description.trim(),
        status,
        dueDate,
        priority,
      },
      editingTask?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      {/* Fundo escurecido */}
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Conteúdo do modal */}
      <div className="relative z-10 w-full max-w-lg max-h-[90vh] flex flex-col rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)] shrink-0">
          <h2
            id="task-modal-title"
            className="font-display text-base font-semibold text-[var(--text-primary)]"
          >
            {editingTask ? 'Editar atividade' : 'Nova atividade'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1">
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {validationError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-400"
            >
              {validationError}
            </div>
          )}

          {/* Campo: Título */}
          <div className="space-y-1.5">
            <label
              htmlFor="task-title-input"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Título da atividade
            </label>
            <input
              id="task-title-input"
              type="text"
              autoFocus
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="Ex.: Preparar apresentação de resultados"
              className="w-full h-10 px-3.5 text-sm rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] transition-colors"
            />
          </div>

          {/* Campo: Descrição */}
          <div className="space-y-1.5">
            <label
              htmlFor="task-desc-input"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Descrição (opcional)
            </label>
            <textarea
              id="task-desc-input"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Adicione detalhes, links ou anotações rápidas..."
              className="w-full p-3 text-sm rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] transition-colors resize-none"
            />
          </div>

          {/* Campos: Status e Data lado a lado */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="task-status-select"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Status
              </label>
              <select
                id="task-status-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full h-10 px-3 text-sm rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] transition-colors"
              >
                {Object.values(TaskStatus).map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="task-date-input"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Data
              </label>
              <input
                id="task-date-input"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] transition-colors"
              />
            </div>
          </div>

          {/* Atalhos rápidos de data */}
          <div className="flex flex-wrap items-center gap-2 -mt-2">
            <span className="text-xs text-[var(--text-muted)]">Atalhos de data:</span>
            {[
              { label: 'Hoje', iso: todayISO },
              { label: 'Amanhã', iso: tomorrowISO },
              { label: 'Em 7 dias', iso: nextWeekISO },
            ].map((shortcut) => (
              <button
                key={shortcut.label}
                type="button"
                onClick={() => setDueDate(shortcut.iso)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  dueDate === shortcut.iso
                    ? 'bg-[var(--accent-soft)] border-blue-400 dark:border-blue-700 text-[var(--accent-primary)]'
                    : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {shortcut.label}
              </button>
            ))}
          </div>

          {/* Campo: Prioridade */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">
              Prioridade
            </span>
            <div className="grid grid-cols-3 gap-2">
              {Object.values(TaskPriority).map((prio) => (
                <button
                  key={prio}
                  type="button"
                  onClick={() => setPriority(prio)}
                  className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    priority === prio
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)]'
                      : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {PRIORITY_LABELS[prio]}
                </button>
              ))}
            </div>
          </div>

          {/* Rodapé de ações */}
          <div className="flex items-center justify-between gap-3 pt-4 border-t border-[var(--border-hairline)]">
            {editingTask && onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(editingTask.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Excluir
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {editingTask ? 'Salvar alterações' : 'Criar tarefa'}
              </button>
            </div>
          </div>
          </form>

          {/* Seção completa de comentários de ações na atividade em edição */}
          {editingTask && (
            <div className="px-6 pb-6 -mt-2">
              <TaskCommentsSection
                comments={editingTask.comments}
                taskId={editingTask.id}
                variant="modal"
                defaultExpanded
                onAddComment={(content) => onAddComment(editingTask.id, content)}
                onUpdateComment={(commentId, content) =>
                  onUpdateComment(editingTask.id, commentId, content)
                }
                onDeleteComment={(commentId) => onDeleteComment(editingTask.id, commentId)}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
