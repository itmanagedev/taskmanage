import { useEffect, useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertCircle,
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  GripVertical,
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  PRIORITY_LABELS,
  STATUS_COLUMNS,
  STATUS_LABELS,
  Task,
  TaskPriority,
  TaskStatus,
} from '@/src/types/task';
import { TaskCommentsSection } from '@/src/components/task-comments-section';
import { WeekDayItem, formatDateBR, getRelativeDateLabel } from '@/src/utils/date-utils';

export interface TaskCardProps {
  /** Dados da tarefa a ser exibida */
  task: Task;
  /** Identificador da coluna atual (ex.: status ou data ISO) para arraste entre colunas */
  containerId?: string;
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
  /** Callback opcional para mover rapidamente para uma coluna de status */
  onMoveToStatus?: (taskId: string, status: TaskStatus) => void;
  /** Lista opcional de dias da semana para mover rapidamente no Quadro por Dias */
  moveTargetDays?: WeekDayItem[];
  /** Callback opcional para mover rapidamente para outro dia */
  onMoveToDate?: (taskId: string, dateISO: string) => void;
  /** Callback opcional para subir/descer a posição do cartão na coluna atual */
  onStepOrder?: (taskId: string, direction: 'up' | 'down') => void;
  /** Indica se o cartão pode subir na coluna atual */
  canMoveUp?: boolean;
  /** Indica se o cartão pode descer na coluna atual */
  canMoveDown?: boolean;
  /** Indica se o cartão está sendo renderizado no DragOverlay */
  isOverlay?: boolean;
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
 * Cartão individual de atividade do Kanban com suporte a arrastar e soltar ordenável
 * (pela alça ou por qualquer área livre do cartão) e menu rápido de movimentação.
 */
export function TaskCard({
  task,
  containerId,
  onEdit,
  onDelete,
  onCycleStatus,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  onMoveToStatus,
  moveTargetDays,
  onMoveToDate,
  onStepOrder,
  canMoveUp = false,
  canMoveDown = false,
  isOverlay = false,
}: TaskCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: {
      type: 'task',
      task,
      containerId: containerId ?? task.status,
    },
    disabled: isOverlay,
  });

  const [isMoveMenuOpen, setIsMoveMenuOpen] = useState(false);
  const moveMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isMoveMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (moveMenuRef.current && !moveMenuRef.current.contains(event.target as Node)) {
        setIsMoveMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMoveMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isMoveMenuOpen]);

  const style = !isOverlay
    ? {
        transform: CSS.Transform.toString(transform),
        transition,
      }
    : undefined;

  const isDone = task.status === TaskStatus.DONE;
  const { Icon: StatusIcon, textClass: statusTextClass } = getStatusVisual(task.status);
  const dateMeta = getRelativeDateLabel(task.dueDate, isDone);

  const hasQuickMove = Boolean(
    onMoveToStatus ||
      (onMoveToDate && moveTargetDays && moveTargetDays.length > 0) ||
      (onStepOrder && (canMoveUp || canMoveDown))
  );

  return (
    <article
      ref={setNodeRef}
      style={style}
      {...(!isOverlay ? listeners : {})}
      {...(!isOverlay ? attributes : {})}
      className={`group relative rounded-lg bg-[var(--bg-surface)] border p-3.5 transition-[border-color,box-shadow,opacity,background-color] duration-150 select-none ${
        isOverlay
          ? 'shadow-2xl border-blue-500/60 dark:border-blue-400/60 cursor-grabbing ring-2 ring-blue-500/20 rotate-[0.5deg]'
          : isDragging
          ? 'opacity-35 border-dashed border-blue-500/60 bg-blue-50/40 dark:bg-blue-950/20'
          : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:shadow-xs cursor-grab active:cursor-grabbing'
      }`}
    >
      {/* Cabeçalho do cartão: alça de arraste, título e ações rápidas */}
      <div className="flex items-start gap-2">
        <button
          type="button"
          data-dnd-handle="true"
          aria-label={`Arrastar tarefa ${task.title}`}
          title="Arrastar para mover entre cartões ou colunas"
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

        {/* Ações discretas (mover / editar / excluir) */}
        <div
          className={`flex items-center gap-0.5 transition-opacity shrink-0 ${
            isMoveMenuOpen
              ? 'opacity-100'
              : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100'
          }`}
        >
          {!isOverlay && hasQuickMove && (
            <div ref={moveMenuRef} data-no-dnd="true" className="relative">
              <button
                type="button"
                onClick={() => setIsMoveMenuOpen((prev) => !prev)}
                aria-label={`Mover tarefa ${task.title}`}
                aria-expanded={isMoveMenuOpen}
                title="Mover tarefa"
                className={`p-1.5 rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isMoveMenuOpen
                    ? 'text-[var(--accent-primary)] bg-[var(--accent-soft)]'
                    : 'text-slate-400 hover:text-[var(--accent-primary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              {isMoveMenuOpen && (
                <div
                  role="menu"
                  aria-label="Opções de movimentação"
                  className="absolute right-0 top-full mt-1.5 z-30 w-52 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-xl py-1.5 text-xs"
                >
                  {/* Reordenação na coluna atual */}
                  {onStepOrder && (canMoveUp || canMoveDown) && (
                    <div className="px-1.5 pb-1.5 mb-1.5 border-b border-[var(--border-hairline)] space-y-0.5">
                      <p className="px-2 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                        Posição na coluna
                      </p>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={!canMoveUp}
                        onClick={() => {
                          onStepOrder(task.id, 'up');
                          setIsMoveMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                      >
                        <ArrowUp className="w-3.5 h-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                        <span>Subir cartão</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={!canMoveDown}
                        onClick={() => {
                          onStepOrder(task.id, 'down');
                          setIsMoveMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                      >
                        <ArrowDown className="w-3.5 h-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                        <span>Descer cartão</span>
                      </button>
                    </div>
                  )}

                  {/* Mover para outra coluna de status */}
                  {onMoveToStatus && (
                    <div className="px-1.5 space-y-0.5">
                      <p className="px-2 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                        Mover para coluna
                      </p>
                      {STATUS_COLUMNS.map((col) => {
                        const isCurrent = task.status === col.id;
                        return (
                          <button
                            key={col.id}
                            type="button"
                            role="menuitem"
                            disabled={isCurrent}
                            onClick={() => {
                              onMoveToStatus(task.id, col.id);
                              setIsMoveMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md transition-colors ${
                              isCurrent
                                ? 'text-[var(--accent-primary)] font-medium bg-[var(--accent-soft)]/50 cursor-default'
                                : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                            }`}
                          >
                            <span>{col.label}</span>
                            {isCurrent && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Mover para outro dia da semana (Quadro por Dias) */}
                  {onMoveToDate && moveTargetDays && moveTargetDays.length > 0 && (
                    <div className="px-1.5 space-y-0.5">
                      <p className="px-2 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                        Mover para dia
                      </p>
                      {moveTargetDays.map((day) => {
                        const isCurrent = task.dueDate === day.iso;
                        return (
                          <button
                            key={day.iso}
                            type="button"
                            role="menuitem"
                            disabled={isCurrent}
                            onClick={() => {
                              onMoveToDate(task.id, day.iso);
                              setIsMoveMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md transition-colors ${
                              isCurrent
                                ? 'text-[var(--accent-primary)] font-medium bg-[var(--accent-soft)]/50 cursor-default'
                                : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                            }`}
                          >
                            <span className="truncate">
                              {day.weekdayShort}, {day.dayNumber} {day.monthShort}
                              {day.isToday ? ' · Hoje' : ''}
                            </span>
                            {isCurrent && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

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
        <div data-no-dnd="true" className="select-text">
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
        </div>
      )}
    </article>
  );
}
