import { Calendar, CheckCircle2, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { STATUS_LABELS, Task, TaskStatus } from '@/src/types/task';
import { formatDateBR, formatFullDayTitle } from '@/src/utils/date-utils';

export interface CompletedListProps {
  /** Lista de tarefas já concluídas */
  tasks: Task[];
  /** Callback para reabrir a tarefa movendo-a de volta para A Fazer */
  onReopen: (id: string) => void;
  /** Callback para abrir o modal de edição */
  onEdit: (task: Task) => void;
  /** Callback para remover definitivamente a tarefa */
  onDelete: (id: string) => void;
  /** Callback para criar nova tarefa quando a lista estiver vazia */
  onNewTask: () => void;
}

/**
 * Visualização limpa em lista agrupada por data para atividades concluídas.
 */
export function CompletedList({
  tasks,
  onReopen,
  onEdit,
  onDelete,
  onNewTask,
}: CompletedListProps) {
  if (tasks.length === 0) {
    return (
      <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-12 text-center">
        <CheckCircle2
          className="w-8 h-8 text-[var(--text-muted)] mx-auto mb-3 opacity-60"
          aria-hidden="true"
        />
        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
          Nenhuma atividade concluída ainda
        </h2>
        <p className="text-sm text-[var(--text-muted)] mt-1 max-w-md mx-auto">
          Ao mover um cartão para Concluído ou clicar no status da atividade, ela aparecerá registrada aqui com sua data.
        </p>
        <button
          type="button"
          onClick={onNewTask}
          className="mt-5 px-4 py-2 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] rounded-lg transition-colors whitespace-nowrap"
        >
          Criar nova tarefa
        </button>
      </div>
    );
  }

  // Agrupa tarefas concluídas por data (mais recentes primeiro)
  const grouped = new Map<string, Task[]>();
  const sorted = [...tasks].sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  for (const task of sorted) {
    const existing = grouped.get(task.dueDate) ?? [];
    existing.push(task);
    grouped.set(task.dueDate, existing);
  }

  return (
    <div className="space-y-6">
      {Array.from(grouped.entries()).map(([dateISO, dayTasks]) => (
        <section
          key={dateISO}
          className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-hidden"
        >
          <div className="flex items-center justify-between px-5 py-3 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)]">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {formatFullDayTitle(dateISO)}
            </h2>
            <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
              {String(dayTasks.length).padStart(2, '0')}{' '}
              {dayTasks.length === 1 ? 'concluída' : 'concluídas'}
            </span>
          </div>

          <ul className="divide-y divide-[var(--border-hairline)]">
            {dayTasks.map((task) => (
              <li
                key={task.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 hover:bg-[var(--bg-subtle)]/50 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onEdit(task)}
                    className="text-left text-sm font-medium text-[var(--text-muted)] line-through hover:text-[var(--text-primary)] transition-colors truncate block max-w-full"
                  >
                    {task.title}
                  </button>
                  {task.description && (
                    <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                      {task.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {STATUS_LABELS[TaskStatus.DONE]}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[var(--text-muted)] whitespace-nowrap">
                      <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {formatDateBR(task.dueDate)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onReopen(task.id)}
                      title="Reabrir tarefa"
                      aria-label={`Reabrir tarefa ${task.title}`}
                      className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(task)}
                      title="Editar tarefa"
                      aria-label={`Editar tarefa ${task.title}`}
                      className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(task.id)}
                      title="Excluir tarefa"
                      aria-label={`Excluir tarefa ${task.title}`}
                      className="p-1.5 rounded text-[var(--text-muted)] hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/30 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
