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
import { AlertCircle, Plus } from 'lucide-react';
import { Task, TaskStatus } from '@/src/types/task';
import { TaskCard } from '@/src/components/task-card';
import { MoveTaskParams } from '@/src/hooks/use-tasks';
import { WeekDayItem, getTodayISO } from '@/src/utils/date-utils';
import { SmartPointerSensor } from '@/src/utils/dnd-sensors';
import { computeInsertedOrder, sortTasksForDayColumn } from '@/src/utils/task-order';

export interface DailyKanbanBoardProps {
  /** Lista de tarefas filtradas por busca/status */
  tasks: Task[];
  /** Os 7 dias da semana atualmente selecionada */
  weekDays: WeekDayItem[];
  /** Callback unificado para mover/reordenar tarefas entre dias e posições */
  onMoveTask: (taskId: string, params: MoveTaskParams) => void;
  /** Callback para adicionar rapidamente uma tarefa em um dia específico */
  onQuickAdd: (title: string, status: TaskStatus, dueDate: string) => void;
  /** Callback para abrir o modal de criação com a data pré-selecionada */
  onOpenNewTask: (status: TaskStatus, dueDate: string) => void;
  /** Callback para editar tarefa */
  onEditTask: (task: Task) => void;
  /** Callback para excluir tarefa */
  onDeleteTask: (id: string) => void;
  /** Callback para avançar o status diretamente no cartão */
  onCycleStatus: (id: string) => void;
  /** Callback para adicionar comentário em um cartão */
  onAddComment: (taskId: string, content: string) => void;
  /** Callback para editar comentário de um cartão */
  onUpdateComment: (taskId: string, commentId: string, content: string) => void;
  /** Callback para remover comentário de um cartão */
  onDeleteComment: (taskId: string, commentId: string) => void;
}

interface DayDragPreviewState {
  taskId: string;
  targetDateISO: string;
  targetIndex: number;
}

interface DayColumnProps {
  day: WeekDayItem;
  weekDays: WeekDayItem[];
  tasks: Task[];
  isDraggingAny: boolean;
  isTargetColumn: boolean;
  onQuickAdd: (title: string, status: TaskStatus, dueDate: string) => void;
  onOpenNewTask: (status: TaskStatus, dueDate: string) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (id: string) => void;
  onCycleStatus: (id: string) => void;
  onAddComment: (taskId: string, content: string) => void;
  onUpdateComment: (taskId: string, commentId: string, content: string) => void;
  onDeleteComment: (taskId: string, commentId: string) => void;
  onMoveToDate: (taskId: string, dateISO: string) => void;
  onStepOrder: (taskId: string, direction: 'up' | 'down') => void;
}

const OVERDUE_CONTAINER_ID = 'overdue';

/** Coluna individual de um dia da semana (receptora de cartões ordenáveis para reagendamento) */
function DayColumn({
  day,
  weekDays,
  tasks,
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
  onMoveToDate,
  onStepOrder,
}: DayColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `day:${day.iso}`,
    data: { type: 'day', dateISO: day.iso },
  });

  const [isAdding, setIsAdding] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');

  const handleQuickSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    onQuickAdd(quickTitle, TaskStatus.TODO, day.iso);
    setQuickTitle('');
    setIsAdding(false);
  };

  const highlighted = isOver || isTargetColumn;
  const itemIds = useMemo(() => tasks.map((t) => t.id), [tasks]);

  return (
    <section
      ref={setNodeRef}
      aria-label={`Atividades de ${day.weekdayFull}, ${day.dayNumber} de ${day.monthShort}`}
      className={`flex flex-col w-[290px] sm:w-[304px] shrink-0 rounded-xl bg-[var(--bg-subtle)] border transition-colors duration-150 min-h-[460px] ${
        highlighted
          ? 'border-blue-500 dark:border-blue-400 ring-2 ring-blue-500/20'
          : day.isToday
          ? 'border-blue-500/40 dark:border-blue-400/40'
          : 'border-[var(--border-hairline)]'
      }`}
    >
      {/* Cabeçalho do dia */}
      <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-[var(--border-hairline)]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2
              className={`font-display text-sm font-semibold truncate ${
                day.isToday ? 'text-[var(--accent-primary)]' : 'text-[var(--text-primary)]'
              }`}
            >
              {day.weekdayShort}, {day.dayNumber} {day.monthShort}
            </h2>
            {day.isToday && (
              <span className="text-xs font-medium text-[var(--accent-primary)] whitespace-nowrap shrink-0">
                · Hoje
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-muted)] font-mono-tabular mt-0.5">
            {tasks.length === 0
              ? 'Livre'
              : tasks.length === 1
              ? '01 atividade'
              : `${String(tasks.length).padStart(2, '0')} atividades`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenNewTask(TaskStatus.TODO, day.iso)}
          aria-label={`Adicionar tarefa para ${day.dayNumber} de ${day.monthShort}`}
          title="Adicionar tarefa neste dia"
          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Lista ordenável de tarefas do dia */}
      <div className="flex-1 p-3 space-y-2.5 overflow-y-auto">
        <SortableContext items={itemIds} strategy={verticalListSortingStrategy}>
          {tasks.length === 0 && !isAdding ? (
            <div
              className={`py-10 px-3 text-center rounded-lg border transition-colors ${
                highlighted && isDraggingAny
                  ? 'border-dashed border-blue-500/60 bg-blue-50/40 dark:bg-blue-950/20'
                  : 'border-transparent'
              }`}
            >
              <p className="text-xs text-[var(--text-muted)]">
                {highlighted && isDraggingAny
                  ? `Solte aqui para agendar em ${day.dayNumber} ${day.monthShort}.`
                  : 'Nenhuma atividade agendada para este dia.'}
              </p>
              {!isDraggingAny && (
                <button
                  type="button"
                  onClick={() => setIsAdding(true)}
                  className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)] hover:underline whitespace-nowrap shrink-0 rounded px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Agendar tarefa
                </button>
              )}
            </div>
          ) : (
            tasks.map((task, idx) => (
              <TaskCard
                key={task.id}
                task={task}
                containerId={day.iso}
                onEdit={onEditTask}
                onDelete={onDeleteTask}
                onCycleStatus={onCycleStatus}
                onAddComment={onAddComment}
                onUpdateComment={onUpdateComment}
                onDeleteComment={onDeleteComment}
                moveTargetDays={weekDays}
                onMoveToDate={onMoveToDate}
                onStepOrder={onStepOrder}
                canMoveUp={idx > 0}
                canMoveDown={idx < tasks.length - 1}
              />
            ))
          )}
        </SortableContext>

        {isAdding ? (
          <form
            onSubmit={handleQuickSubmit}
            className="rounded-lg bg-[var(--bg-surface)] border border-blue-500/60 p-3 space-y-2.5"
          >
            <label htmlFor={`quick-day-${day.iso}`} className="sr-only">
              Título da tarefa para {day.dayNumber} de {day.monthShort}
            </label>
            <input
              id={`quick-day-${day.iso}`}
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
              placeholder="Atividade para este dia..."
              className="w-full text-sm bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setQuickTitle('');
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-md whitespace-nowrap shrink-0"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!quickTitle.trim()}
                className="px-3 py-1.5 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-40 rounded-md whitespace-nowrap shrink-0"
              >
                Salvar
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
              Nova neste dia
            </button>
          )
        )}
      </div>
    </section>
  );
}

/**
 * Quadro Kanban organizado por Dias da Semana.
 * Permite reordenar cartões dentro do mesmo dia e arrastar entre dias (inclusive de Atrasadas) para reagendar.
 */
export function DailyKanbanBoard({
  tasks,
  weekDays,
  onMoveTask,
  onQuickAdd,
  onOpenNewTask,
  onEditTask,
  onDeleteTask,
  onCycleStatus,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
}: DailyKanbanBoardProps) {
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [dragPreview, setDragPreview] = useState<DayDragPreviewState | null>(null);
  const todayISO = getTodayISO();

  const sensors = useSensors(
    useSensor(SmartPointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const weekDateSet = useMemo(() => new Set(weekDays.map((d) => d.iso)), [weekDays]);
  const firstWeekDayISO = weekDays[0]?.iso ?? todayISO;

  // Atividades atrasadas que ficaram fora da semana atual (anteriores ao primeiro dia da semana)
  const baseOverdueOutsideWeek = useMemo(
    () =>
      tasks
        .filter(
          (t) =>
            t.status !== TaskStatus.DONE && t.dueDate < todayISO && t.dueDate < firstWeekDayISO
        )
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [tasks, todayISO, firstWeekDayISO]
  );

  // Tarefas ordenadas por cada dia da semana
  const baseDayColumns = useMemo(() => {
    const map: Record<string, Task[]> = {};
    weekDays.forEach((day) => {
      map[day.iso] = sortTasksForDayColumn(tasks.filter((t) => t.dueDate === day.iso));
    });
    return map;
  }, [tasks, weekDays]);

  // Prévia visual ao vivo quando o cartão entra em outra coluna de dia durante o arraste
  const { displayDayColumns, displayOverdue } = useMemo(() => {
    if (!dragPreview) {
      return {
        displayDayColumns: baseDayColumns,
        displayOverdue: baseOverdueOutsideWeek,
      };
    }

    const draggedTask = tasks.find((t) => t.id === dragPreview.taskId);
    if (!draggedTask || !weekDateSet.has(dragPreview.targetDateISO)) {
      return {
        displayDayColumns: baseDayColumns,
        displayOverdue: baseOverdueOutsideWeek,
      };
    }

    const nextDays: Record<string, Task[]> = {};
    weekDays.forEach((day) => {
      nextDays[day.iso] = (baseDayColumns[day.iso] ?? []).filter(
        (t) => t.id !== dragPreview.taskId
      );
    });

    const targetList = [...(nextDays[dragPreview.targetDateISO] ?? [])];
    const clampedIndex = Math.max(0, Math.min(dragPreview.targetIndex, targetList.length));
    targetList.splice(clampedIndex, 0, draggedTask);
    nextDays[dragPreview.targetDateISO] = targetList;

    const nextOverdue = baseOverdueOutsideWeek.filter((t) => t.id !== dragPreview.taskId);
    return {
      displayDayColumns: nextDays,
      displayOverdue: nextOverdue,
    };
  }, [baseDayColumns, baseOverdueOutsideWeek, dragPreview, tasks, weekDateSet, weekDays]);

  const activeTask = useMemo(
    () => (activeTaskId ? tasks.find((t) => t.id === activeTaskId) ?? null : null),
    [activeTaskId, tasks]
  );

  const findContainerInDisplay = (id: string): string | null => {
    if (displayOverdue.some((t) => t.id === id)) {
      return OVERDUE_CONTAINER_ID;
    }
    for (const day of weekDays) {
      if ((displayDayColumns[day.iso] ?? []).some((t) => t.id === id)) {
        return day.iso;
      }
    }
    return null;
  };

  const resolveOverDayISO = (over: DragOverEvent['over']): string | null => {
    if (!over) return null;
    const data = over.data.current;
    if (data?.type === 'day' && typeof data.dateISO === 'string') {
      return data.dateISO;
    }
    const container = findContainerInDisplay(String(over.id));
    if (container && weekDateSet.has(container)) {
      return container;
    }
    return null;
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
    const overDayISO = resolveOverDayISO(over);

    // Só transfere a prévia ao cruzar para uma coluna de dia válida diferente da atual
    if (!activeContainer || !overDayISO || activeContainer === overDayISO) {
      return;
    }

    const overItems = displayDayColumns[overDayISO] ?? [];
    let targetIndex = overItems.length;

    if (over.data.current?.type !== 'day') {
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
        prev.targetDateISO === overDayISO &&
        prev.targetIndex === targetIndex
      ) {
        return prev;
      }
      return {
        taskId: activeId,
        targetDateISO: overDayISO,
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
    const finalDateISO = resolveOverDayISO(over) ?? dragPreview?.targetDateISO ?? null;

    // Se soltou fora de uma coluna de dia válida (ex.: permaneceu em Atrasadas), não altera nada
    if (!finalDateISO || !weekDateSet.has(finalDateISO)) {
      resetDragState();
      return;
    }

    const currentDayList = displayDayColumns[finalDateISO] ?? [];
    const siblings = currentDayList.filter((t) => t.id !== activeId);

    let targetIndex = siblings.length;

    if (over.data.current?.type === 'day' || overId === activeId) {
      const existingIdx = currentDayList.findIndex((t) => t.id === activeId);
      targetIndex = existingIdx !== -1 ? existingIdx : siblings.length;
    } else {
      const overIndex = currentDayList.findIndex((t) => t.id === overId);
      if (overIndex !== -1) {
        targetIndex = overIndex;
      }
    }

    targetIndex = Math.max(0, Math.min(targetIndex, siblings.length));

    const sameDay = finalDateISO === draggedTask.dueDate;
    const originalList = baseDayColumns[draggedTask.dueDate] ?? [];
    const originalIndex = originalList.findIndex((t) => t.id === activeId);

    resetDragState();

    if (sameDay && originalIndex === targetIndex) {
      return;
    }

    const { order, rebalanceUpdates } = computeInsertedOrder(siblings, activeId, targetIndex);
    onMoveTask(activeId, {
      dueDate: sameDay ? undefined : finalDateISO,
      order,
      rebalanceUpdates,
    });
  };

  const handleDragCancel = () => {
    setActiveTaskId(null);
    setDragPreview(null);
  };

  // Movimentação rápida via menu do cartão (para outro dia da semana)
  const handleQuickMoveToDate = (taskId: string, targetDateISO: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.dueDate === targetDateISO) return;

    const siblings = (baseDayColumns[targetDateISO] ?? []).filter((t) => t.id !== taskId);
    const { order, rebalanceUpdates } = computeInsertedOrder(siblings, taskId, siblings.length);
    onMoveTask(taskId, {
      dueDate: targetDateISO,
      order,
      rebalanceUpdates,
    });
  };

  // Reordenação rápida via menu do cartão (Subir / Descer dentro do dia)
  const handleStepOrder = (taskId: string, direction: 'up' | 'down') => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const dayList = baseDayColumns[task.dueDate] ?? [];
    const currentIndex = dayList.findIndex((t) => t.id === taskId);
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (currentIndex === -1 || targetIndex < 0 || targetIndex >= dayList.length) return;

    const siblings = dayList.filter((t) => t.id !== taskId);
    const { order, rebalanceUpdates } = computeInsertedOrder(siblings, taskId, targetIndex);
    onMoveTask(taskId, {
      order,
      rebalanceUpdates,
    });
  };

  const overdueIds = useMemo(() => displayOverdue.map((t) => t.id), [displayOverdue]);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="flex gap-4 overflow-x-auto pb-4 items-start">
        {/* Coluna condicional de atrasadas de semanas anteriores para não perder nada */}
        {baseOverdueOutsideWeek.length > 0 && (
          <section
            aria-label="Atividades atrasadas de dias anteriores"
            className="flex flex-col w-[290px] sm:w-[304px] shrink-0 rounded-xl bg-red-50/50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/60 min-h-[460px]"
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-red-200/80 dark:border-red-900/50">
              <div>
                <div className="flex items-center gap-1.5 text-red-700 dark:text-red-400">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <h2 className="font-display text-sm font-semibold">Atrasadas</h2>
                </div>
                <p className="text-xs text-red-600/80 dark:text-red-400/80 font-mono-tabular mt-0.5">
                  Arraste para reagendar na semana
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-red-700 dark:text-red-400">
                {String(displayOverdue.length).padStart(2, '0')}
              </span>
            </div>

            <div className="flex-1 p-3 space-y-2.5 overflow-y-auto">
              <SortableContext items={overdueIds} strategy={verticalListSortingStrategy}>
                {displayOverdue.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    containerId={OVERDUE_CONTAINER_ID}
                    onEdit={onEditTask}
                    onDelete={onDeleteTask}
                    onCycleStatus={onCycleStatus}
                    onAddComment={onAddComment}
                    onUpdateComment={onUpdateComment}
                    onDeleteComment={onDeleteComment}
                    moveTargetDays={weekDays}
                    onMoveToDate={handleQuickMoveToDate}
                  />
                ))}
              </SortableContext>
            </div>
          </section>
        )}

        {/* As 7 colunas dos dias da semana */}
        {weekDays.map((day) => (
          <DayColumn
            key={day.iso}
            day={day}
            weekDays={weekDays}
            tasks={displayDayColumns[day.iso] ?? []}
            isDraggingAny={Boolean(activeTaskId)}
            isTargetColumn={dragPreview?.targetDateISO === day.iso}
            onQuickAdd={onQuickAdd}
            onOpenNewTask={onOpenNewTask}
            onEditTask={onEditTask}
            onDeleteTask={onDeleteTask}
            onCycleStatus={onCycleStatus}
            onAddComment={onAddComment}
            onUpdateComment={onUpdateComment}
            onDeleteComment={onDeleteComment}
            onMoveToDate={handleQuickMoveToDate}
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
