import { FormEvent, useMemo, useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CheckCircle2, Circle, Clock, Plus } from 'lucide-react';
import { STATUS_COLUMNS, StatusColumnConfig, Task, TaskStatus } from '@/src/types/task';
import { TaskCard } from '@/src/components/task-card';
import { MoveTaskParams } from '@/src/hooks/use-tasks';
import { getTodayISO } from '@/src/utils/date-utils';
import { SmartPointerSensor } from '@/src/utils/dnd-sensors';
import { computeInsertedOrder, sortTasksForStatusColumn } from '@/src/utils/task-order';

export interface KanbanBoardProps {
  /** Lista de tarefas já filtradas pelo dia/busca ativos */
  tasks: Task[];
  /** Data padrão aplicada ao criar rapidamente uma tarefa dentro da coluna */
  defaultDueDate: string;
  /** Callback unificado para mover/reordenar uma tarefa entre cartões e colunas */
  onMoveTask: (taskId: string, params: MoveTaskParams) => void;
  /** Callback para criação rápida de tarefa na coluna */
  onQuickAdd: (title: string, status: TaskStatus, dueDate: string) => void;
  /** Callback para abrir o modal completo pré-preenchido com o status */
  onOpenNewTask: (status: TaskStatus, dueDate?: string) => void;
  /** Callback para editar tarefa existente */
  onEditTask: (task: Task) => void;
  /** Callback para excluir tarefa */
  onDeleteTask: (id: string) => void;
  /** Callback para ciclar status diretamente no cartão */
  onCycleStatus: (id: string) => void;
  /** Callback para adicionar comentário em um cartão */
  onAddComment: (taskId: string, content: string) => void;
  /** Callback para editar comentário de um cartão */
  onUpdateComment: (taskId: string, commentId: string, content: string) => void;
  /** Callback para remover comentário de um cartão */
  onDeleteComment: (taskId: string, commentId: string) => void;
}

interface DragPreviewState {
  taskId: string;
  targetStatus: TaskStatus;
  targetIndex: number;
}

interface StatusColumnProps {
  column: StatusColumnConfig;
  tasks: Task[];
  defaultDueDate: string;
  isDraggingAny: boolean;
  isTargetColumn: boolean;
  onQuickAdd: (title: string, status: TaskStatus, dueDate: string) => void;
  onOpenNewTask: (status: TaskStatus, dueDate?: string) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (id: string) => void;
  onCycleStatus: (id: string) => void;
  onAddComment: (taskId: string, content: string) => void;
  onUpdateComment: (taskId: string, commentId: string, content: string) => void;
  onDeleteComment: (taskId: string, commentId: string) => void;
  onMoveToStatus: (taskId: string, status: TaskStatus) => void;
  onStepOrder: (taskId: string, direction: 'up' | 'down') => void;
}

function getColumnHeaderIcon(status: TaskStatus) {
  switch (status) {
    case TaskStatus.IN_PROGRESS:
      return <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />;
    case TaskStatus.DONE:
      return (
        <CheckCircle2
          className="w-4 h-4 text-emerald-600 dark:text-emerald-400"
          aria-hidden="true"
        />
      );
    case TaskStatus.TODO:
    default:
      return <Circle className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />;
  }
}

/** Coluna individual de status receptora de cartões ordenáveis */
function StatusColumn({
  column,
  tasks,
  defaultDueDate,
  isDraggingAny,
  isTargetColumn,
  onQuickAdd,
  onOpenNewTask,
  onEditTask,
  onDeleteTask,
  onCycleStatus,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  onMoveToStatus,
  onStepOrder,
}: StatusColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `status:${column.id}`,
    data: { type: 'column', status: column.id },
  });

  const [isAdding, setIsAdding] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');

  const handleQuickSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    onQuickAdd(quickTitle, column.id, defaultDueDate || getTodayISO());
    setQuickTitle('');
    setIsAdding(false);
  };

  const highlighted = isOver || isTargetColumn;
  const itemIds = useMemo(() => tasks.map((t) => t.id), [tasks]);

  return (
    <section
      ref={setNodeRef}
      aria-label={`Coluna ${column.label}`}
      className={`flex flex-col rounded-xl bg-[var(--bg-subtle)] border transition-colors duration-150 min-h-[420px] ${
        highlighted
          ? 'border-blue-500 dark:border-blue-400 ring-2 ring-blue-500/20'
          : 'border-[var(--border-hairline)]'
      }`}
    >
      {/* Cabeçalho da coluna */}
      <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-[var(--border-hairline)]">
        <div className="flex items-center gap-2 min-w-0">
          {getColumnHeaderIcon(column.id)}
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
            {column.label}
          </h2>
          <span className="font-mono-tabular text-xs text-[var(--text-muted)] shrink-0">
            {String(tasks.length).padStart(2, '0')}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onOpenNewTask(column.id, defaultDueDate)}
          aria-label={`Nova tarefa em ${column.label}`}
          title={`Nova tarefa em ${column.label}`}
          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Lista ordenável de cartões */}
      <div className="flex-1 p-3 space-y-2.5 overflow-y-auto">
        <SortableContext items={itemIds} strategy={verticalListSortingStrategy}>
          {tasks.length === 0 && !isAdding ? (
            <div
              className={`py-10 px-4 text-center rounded-lg border transition-colors ${
                highlighted && isDraggingAny
                  ? 'border-dashed border-blue-500/60 bg-blue-50/40 dark:bg-blue-950/20'
                  : 'border-transparent'
              }`}
            >
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {highlighted && isDraggingAny
                  ? `Solte o cartão aqui para mover para ${column.label}.`
                  : column.emptyText}
              </p>
              {!isDraggingAny && (
                <button
                  type="button"
                  onClick={() => setIsAdding(true)}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)] hover:underline whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded px-2 py-1"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Adicionar tarefa
                </button>
              )}
            </div>
          ) : (
            tasks.map((task, idx) => (
              <TaskCard
                key={task.id}
                task={task}
                containerId={column.id}
                onEdit={onEditTask}
                onDelete={onDeleteTask}
                onCycleStatus={onCycleStatus}
                onAddComment={onAddComment}
                onUpdateComment={onUpdateComment}
                onDeleteComment={onDeleteComment}
                onMoveToStatus={onMoveToStatus}
                onStepOrder={onStepOrder}
                canMoveUp={idx > 0}
                canMoveDown={idx < tasks.length - 1}
              />
            ))
          )}
        </SortableContext>

        {/* Adição rápida inline na base da coluna */}
        {isAdding ? (
          <form
            onSubmit={handleQuickSubmit}
            className="rounded-lg bg-[var(--bg-surface)] border border-blue-500/60 p-3 space-y-2.5"
          >
            <label htmlFor={`quick-input-${column.id}`} className="sr-only">
              Título da nova tarefa em {column.label}
            </label>
            <input
              id={`quick-input-${column.id}`}
              type="text"
              autoFocus
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setIsAdding(false);
                  setQuickTitle('');
                }
              }}
              placeholder="Digite o título da atividade..."
              className="w-full text-sm bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setQuickTitle('');
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!quickTitle.trim()}
                className="px-3 py-1.5 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Adicionar
              </button>
            </div>
          </form>
        ) : (
          tasks.length > 0 && (
            <button
              type="button"
              onClick={() => setIsAdding(true)}
              className="w-full flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Adicionar atividade rápida
            </button>
          )
        )}
      </div>
    </section>
  );
}

/**
 * Quadro Kanban clássico organizado por colunas de Status (A Fazer, Em Andamento, Concluído)
 * com arrastar e soltar fluido entre cartões e colunas, reordenação persistente e menu rápido.
 */
export function KanbanBoard({
  tasks,
  defaultDueDate,
  onMoveTask,
  onQuickAdd,
  onOpenNewTask,
  onEditTask,
  onDeleteTask,
  onCycleStatus,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
}: KanbanBoardProps) {
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [dragPreview, setDragPreview] = useState<DragPreviewState | null>(null);

  const sensors = useSensors(
    useSensor(SmartPointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Agrupa e ordena tarefas por coluna de status com base no estado persistido/otimista
  const baseColumns = useMemo(() => {
    const grouped: Record<TaskStatus, Task[]> = {
      [TaskStatus.TODO]: [],
      [TaskStatus.IN_PROGRESS]: [],
      [TaskStatus.DONE]: [],
    };
    tasks.forEach((task) => {
      grouped[task.status].push(task);
    });
    STATUS_COLUMNS.forEach((col) => {
      grouped[col.id] = sortTasksForStatusColumn(grouped[col.id]);
    });
    return grouped;
  }, [tasks]);

  // Aplica a prévia ao vivo quando o cartão cruza para outra coluna durante o arraste
  const displayColumns = useMemo(() => {
    if (!dragPreview) return baseColumns;
    const draggedTask = tasks.find((t) => t.id === dragPreview.taskId);
    if (!draggedTask) return baseColumns;

    const next: Record<TaskStatus, Task[]> = {
      [TaskStatus.TODO]: baseColumns[TaskStatus.TODO].filter((t) => t.id !== dragPreview.taskId),
      [TaskStatus.IN_PROGRESS]: baseColumns[TaskStatus.IN_PROGRESS].filter(
        (t) => t.id !== dragPreview.taskId
      ),
      [TaskStatus.DONE]: baseColumns[TaskStatus.DONE].filter((t) => t.id !== dragPreview.taskId),
    };

    const targetList = [...next[dragPreview.targetStatus]];
    const clampedIndex = Math.max(0, Math.min(dragPreview.targetIndex, targetList.length));
    targetList.splice(clampedIndex, 0, draggedTask);
    next[dragPreview.targetStatus] = targetList;
    return next;
  }, [baseColumns, dragPreview, tasks]);

  const activeTask = useMemo(
    () => (activeTaskId ? tasks.find((t) => t.id === activeTaskId) ?? null : null),
    [activeTaskId, tasks]
  );

  const findContainerInDisplay = (id: string): TaskStatus | null => {
    for (const col of STATUS_COLUMNS) {
      if (displayColumns[col.id].some((t) => t.id === id)) {
        return col.id;
      }
    }
    return null;
  };

  const resolveOverContainer = (over: DragOverEvent['over']): TaskStatus | null => {
    if (!over) return null;
    const data = over.data.current;
    if (data?.type === 'column' && data.status) {
      return data.status as TaskStatus;
    }
    return findContainerInDisplay(String(over.id));
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveTaskId(String(event.active.id));
    setDragPreview(null);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const activeContainer = findContainerInDisplay(activeId);
    const overContainer = resolveOverContainer(over);
    if (!activeContainer || !overContainer || activeContainer === overContainer) {
      return;
    }

    // Move o cartão na prévia para a nova coluna no índice exato sob o ponteiro
    const overItems = displayColumns[overContainer];
    let targetIndex = overItems.length;

    if (over.data.current?.type !== 'column') {
      const overIndex = overItems.findIndex((t) => t.id === overId);
      if (overIndex !== -1) {
        const translatedTop = active.rect.current.translated?.top;
        const isBelowOverItem =
          typeof translatedTop === 'number' &&
          translatedTop > over.rect.top + over.rect.height / 2;
        targetIndex = overIndex + (isBelowOverItem ? 1 : 0);
      }
    }

    setDragPreview((prev) => {
      if (
        prev &&
        prev.taskId === activeId &&
        prev.targetStatus === overContainer &&
        prev.targetIndex === targetIndex
      ) {
        return prev;
      }
      return {
        taskId: activeId,
        targetStatus: overContainer,
        targetIndex,
      };
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const activeId = String(active.id);
    const draggedTask = tasks.find((t) => t.id === activeId);

    const resetDragState = () => {
      setActiveTaskId(null);
      setDragPreview(null);
    };

    if (!draggedTask || !over) {
      resetDragState();
      return;
    }

    const overId = String(over.id);
    const finalStatus =
      resolveOverContainer(over) ?? dragPreview?.targetStatus ?? draggedTask.status;

    const currentColumnList = displayColumns[finalStatus];
    const siblings = currentColumnList.filter((t) => t.id !== activeId);

    let targetIndex = siblings.length;

    if (over.data.current?.type === 'column') {
      const existingIdx = currentColumnList.findIndex((t) => t.id === activeId);
      targetIndex = existingIdx !== -1 ? existingIdx : siblings.length;
    } else if (overId === activeId) {
      const existingIdx = currentColumnList.findIndex((t) => t.id === activeId);
      targetIndex = existingIdx !== -1 ? existingIdx : siblings.length;
    } else {
      const overIndex = currentColumnList.findIndex((t) => t.id === overId);
      if (overIndex !== -1) {
        targetIndex = overIndex;
      }
    }

    targetIndex = Math.max(0, Math.min(targetIndex, siblings.length));

    const originalList = baseColumns[draggedTask.status];
    const originalIndex = originalList.findIndex((t) => t.id === activeId);
    const sameColumn = finalStatus === draggedTask.status;

    resetDragState();

    // Evita gravações redundantes se o cartão terminou exatamente onde começou
    if (sameColumn && originalIndex === targetIndex) {
      return;
    }

    const { order, rebalanceUpdates } = computeInsertedOrder(siblings, activeId, targetIndex);
    onMoveTask(activeId, {
      status: sameColumn ? undefined : finalStatus,
      order,
      rebalanceUpdates,
    });
  };

  const handleDragCancel = () => {
    setActiveTaskId(null);
    setDragPreview(null);
  };

  // Movimentação rápida via menu do cartão (para outra coluna de status)
  const handleQuickMoveToStatus = (taskId: string, targetStatus: TaskStatus) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === targetStatus) return;

    const siblings = baseColumns[targetStatus].filter((t) => t.id !== taskId);
    const { order, rebalanceUpdates } = computeInsertedOrder(siblings, taskId, siblings.length);
    onMoveTask(taskId, {
      status: targetStatus,
      order,
      rebalanceUpdates,
    });
  };

  // Reordenação rápida via menu do cartão (Subir / Descer na coluna)
  const handleStepOrder = (taskId: string, direction: 'up' | 'down') => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const columnList = baseColumns[task.status];
    const currentIndex = columnList.findIndex((t) => t.id === taskId);
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (currentIndex === -1 || targetIndex < 0 || targetIndex >= columnList.length) return;

    const siblings = columnList.filter((t) => t.id !== taskId);
    const { order, rebalanceUpdates } = computeInsertedOrder(siblings, taskId, targetIndex);
    onMoveTask(taskId, {
      order,
      rebalanceUpdates,
    });
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {STATUS_COLUMNS.map((column) => (
          <StatusColumn
            key={column.id}
            column={column}
            tasks={displayColumns[column.id]}
            defaultDueDate={defaultDueDate}
            isDraggingAny={Boolean(activeTaskId)}
            isTargetColumn={dragPreview?.targetStatus === column.id}
            onQuickAdd={onQuickAdd}
            onOpenNewTask={onOpenNewTask}
            onEditTask={onEditTask}
            onDeleteTask={onDeleteTask}
            onCycleStatus={onCycleStatus}
            onAddComment={onAddComment}
            onUpdateComment={onUpdateComment}
            onDeleteComment={onDeleteComment}
            onMoveToStatus={handleQuickMoveToStatus}
            onStepOrder={handleStepOrder}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={null}>
        {activeTask ? (
          <TaskCard
            task={activeTask}
            onEdit={onEditTask}
            onDelete={onDeleteTask}
            onCycleStatus={onCycleStatus}
            onAddComment={onAddComment}
            onUpdateComment={onUpdateComment}
            onDeleteComment={onDeleteComment}
            isOverlay
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
