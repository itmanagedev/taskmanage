import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  GripVertical,
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  Task,
  TaskPriority,
  TaskStatus,
} from '@/src/types/task';
import { TaskCommentsSection } from '@/src/components/task-comments-section';
import { formatDateBR, getRelativeDateLabel } from '@/src/utils/date-utils';

export interface TaskCardProps {
  /** Dados da tarefa a ser exibida */
  task: Task;
  /** Callback para abrir edição da tarefa */
  onEdit: (task: Task) => void;
  /** Callback para remover a tarefa */
  onDelete: (id: string) => void;
  /** Callback para avançar o status rapidamente ao clicar no status */
  onCycleStatus: (id: string) => void;
  /** Callback para adicionar um comentário de ação no cartão */
  onAddComment: (taskId: string, content: string) => void;
  /** Callback para editar um comentário do cartão */
  onUpdateComment: (taskId: string, commentId: string, content: string) => void;
  /** Callback para remover um comentário do cartão */
  onDeleteComment: (taskId: string, commentId: string) => void;
  /** Indica se o cartão está sendo renderizado no DragOverlay */
  isOverlay?: boolean;
  /** Prefixo de contexto para manter IDs de drag únicos entre visualizações */
  dragIdPrefix?: string;
}

/** Retorna ícone e classe semântica do status (sempre acompanhados de rótulo textual) */
function getStatusVisual(status: TaskStatus) {
  switch (status) {
    case TaskStatus.IN_PROGRESS:
      return {
        Icon: Clock,
        textClass: 'text-amber-700 dark:text-amber-400',
      };
    case TaskStatus.DONE:
      return {
        Icon: CheckCircle2,
        textClass: 'text-emerald-700 dark:text-emerald-400',
      };
    case TaskStatus.TODO:
    default:
      return {
        Icon: Circle,
        textClass: 'text-slate-600 dark:text-slate-400',
      };
  }
}

/**
 * Cartão individual de atividade do Kanban.
 * Exibe claramente título, descrição opcional, status clicável e data formatada
 * sem caixas em formato de pílula ou bordas laterais grossas.
 */
export function TaskCard({
  task,
  onEdit,
  onDelete,
  onCycleStatus,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  isOverlay = false,
  dragIdPrefix = 'task',
}: TaskCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `${dragIdPrefix}:${task.id}`,
    data: { task },
    disabled: isOverlay,
  });

  const style =
    transform && !isOverlay
      ? {
          transform: CSS.Translate.toString(transform),
        }
      : undefined;

  const isDone = task.status === TaskStatus.DONE;
  const { Icon: StatusIcon, textClass: statusTextClass } = getStatusVisual(task.status);
  const dateMeta = getRelativeDateLabel(task.dueDate, isDone);

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`group relative rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-3.5 transition-[border-color,box-shadow,opacity,transform] duration-150 ${
        isOverlay
          ? 'shadow-xl border-blue-500/50 dark:border-blue-400/50 cursor-grabbing ring-1 ring-blue-500/20'
          : isDragging
          ? 'opacity-35 border-dashed border-[var(--border-strong)]'
          : 'hover:border-[var(--border-strong)] hover:shadow-xs'
      }`}
    >
      {/* Cabeçalho do cartão: alça de arraste, título e ações rápidas */}
      <div className="flex items-start gap-2">
        <button
          type="button"
          {...listeners}
          {...attributes}
          aria-label={`Arrastar tarefa ${task.title}`}
          title="Arrastar tarefa"
          className="mt-0.5 -ml-1 p-1 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 cursor-grab active:cursor-grabbing rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 shrink-0 touch-none"
        >
          <GripVertical className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onEdit(task)}
            className={`text-left w-full text-[14px] font-medium leading-snug transition-colors focus-visible:outline-none focus-visible:underline ${
              isDone
                ? 'line-through text-[var(--text-muted)]'
                : 'text-[var(--text-primary)] hover:text-[var(--accent-primary)]'
            }`}
          >
            {task.title}
          </button>

          {task.description && (
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)] line-clamp-2">
              {task.description}
            </p>
          )}
        </div>

        {/* Ações discretas (editar / excluir) */}
        <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity shrink-0">
          <button
            type="button"
            onClick={() => onEdit(task)}
            aria-label={`Editar tarefa ${task.title}`}
            title="Editar tarefa"
            className="p-1.5 rounded text-slate-400 hover:text-slate-700 hover:bg-[var(--bg-subtle)] dark:hover:text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(task.id)}
            aria-label={`Excluir tarefa ${task.title}`}
            title="Excluir tarefa"
            className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Rodapé do cartão: Status e Data em texto limpo com separadores tipográficos */}
      <div className="mt-3 pt-2.5 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onCycleStatus(task.id)}
            title="Clique para alterar o status"
            className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap shrink-0 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded px-0.5 -ml-0.5 ${statusTextClass}`}
          >
            <StatusIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{STATUS_LABELS[task.status]}</span>
          </button>

          {task.priority === TaskPriority.HIGH && !isDone && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span className="text-red-600 dark:text-red-400 font-medium whitespace-nowrap shrink-0">
                Prioridade {PRIORITY_LABELS[task.priority]}
              </span>
            </>
          )}
        </div>

        <div
          title={`Data programada: ${formatDateBR(task.dueDate)}`}
          className={`inline-flex items-center gap-1.5 font-mono-tabular whitespace-nowrap shrink-0 ${
            dateMeta.isOverdue
              ? 'text-red-600 dark:text-red-400 font-medium'
              : dateMeta.isToday
              ? 'text-blue-700 dark:text-blue-400 font-medium'
              : 'text-[var(--text-muted)]'
          }`}
        >
          {dateMeta.isOverdue ? (
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{dateMeta.text}</span>
        </div>
      </div>

      {/* Seção recolhível de comentários das ações diretamente no card */}
      {!isOverlay && (
        <TaskCommentsSection
          comments={task.comments}
          taskId={task.id}
          variant="card"
          defaultExpanded={false}
          onAddComment={(content) => onAddComment(task.id, content)}
          onUpdateComment={(commentId, content) =>
            onUpdateComment(task.id, commentId, content)
          }
          onDeleteComment={(commentId) => onDeleteComment(task.id, commentId)}
        />
      )}
    </article>
  );
}
