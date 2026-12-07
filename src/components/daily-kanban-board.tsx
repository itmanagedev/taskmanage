import { FormEvent, useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { AlertCircle, Plus } from 'lucide-react';
import { Task, TaskStatus } from '@/src/types/task';
import { TaskCard } from '@/src/components/task-card';
import { WeekDayItem, getTodayISO } from '@/src/utils/date-utils';

export interface DailyKanbanBoardProps {
  /** Lista de tarefas filtradas por busca/status */
  tasks: Task[];
  /** Os 7 dias da semana atualmente selecionada */
  weekDays: WeekDayItem[];
  /** Callback ao arrastar uma tarefa para a coluna de outro dia */
  onMoveDate: (taskId: string, newDate: string) => void;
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

interface DayColumnProps {
  day: WeekDayItem;
  tasks: Task[];
  onQuickAdd: (title: string, status: TaskStatus, dueDate: string) => void;
  onOpenNewTask: (status: TaskStatus, dueDate: string) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (id: string) => void;
  onCycleStatus: (id: string) => void;
  onAddComment: (taskId: string, content: string) => void;
  onUpdateComment: (taskId: string, commentId: string, content: string) => void;
  onDeleteComment: (taskId: string, commentId: string) => void;
}

/** Coluna individual de um dia da semana (receptora de drag-and-drop para reagendamento) */
function DayColumn({
  day,
  tasks,
  onQuickAdd,
  onOpenNewTask,
  onEditTask,
  onDeleteTask,
  onCycleStatus,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
}: DayColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `day:${day.iso}`,
    data: { dateISO: day.iso },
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

  // Ordena atividades do dia: A Fazer / Em Andamento primeiro, Concluído por último
  const statusOrder: Record<TaskStatus, number> = {
    [TaskStatus.IN_PROGRESS]: 0,
    [TaskStatus.TODO]: 1,
    [TaskStatus.DONE]: 2,
  };
  const sortedTasks = [...tasks].sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);

  return (
    <section
      ref={setNodeRef}
      aria-label={`Atividades de ${day.weekdayFull}, ${day.dayNumber} de ${day.monthShort}`}
      className={`flex flex-col w-[290px] sm:w-[304px] shrink-0 rounded-xl bg-[var(--bg-subtle)] border transition-colors duration-150 min-h-[460px] ${
        isOver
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
            {sortedTasks.length === 0
              ? 'Livre'
              : sortedTasks.length === 1
              ? '01 atividade'
              : `${String(sortedTasks.length).padStart(2, '0')} atividades`}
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

      {/* Lista de tarefas do dia */}
      <div className="flex-1 p-3 space-y-2.5 overflow-y-auto">
        {sortedTasks.length === 0 && !isAdding ? (
          <div className="py-10 px-3 text-center">
            <p className="text-xs text-[var(--text-muted)]">
              Nenhuma atividade agendada para este dia.
            </p>
            <button
              type="button"
              onClick={() => setIsAdding(true)}
              className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)] hover:underline whitespace-nowrap shrink-0 rounded px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Agendar tarefa
            </button>
          </div>
        ) : (
          sortedTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              onEdit={onEditTask}
              onDelete={onDeleteTask}
              onCycleStatus={onCycleStatus}
              onAddComment={onAddComment}
              onUpdateComment={onUpdateComment}
              onDeleteComment={onDeleteComment}
              dragIdPrefix="day-card"
            />
          ))
        )}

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
          sortedTasks.length > 0 && (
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
 * Permite visualizar todas as atividades dia a dia e arrastar cartões entre dias para reagendar.
 */
export function DailyKanbanBoard({
  tasks,
  weekDays,
  onMoveDate,
  onQuickAdd,
  onOpenNewTask,
  onEditTask,
  onDeleteTask,
  onCycleStatus,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
}: DailyKanbanBoardProps) {
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const todayISO = getTodayISO();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor)
  );

  // Atividades atrasadas que ficaram fora da semana atual (anteriores ao primeiro dia da semana)
  const firstWeekDayISO = weekDays[0]?.iso ?? todayISO;
  const overdueOutsideWeek = tasks
    .filter(
      (t) =>
        t.status !== TaskStatus.DONE && t.dueDate < todayISO && t.dueDate < firstWeekDayISO
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const handleDragStart = (event: DragStartEvent) => {
    const draggedTask = event.active.data.current?.task as Task | undefined;
    if (draggedTask) setActiveTask(draggedTask);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTask(null);
    const { active, over } = event;
    if (!over) return;

    const draggedTask = active.data.current?.task as Task | undefined;
    const targetDateISO = over.data.current?.dateISO as string | undefined;

    if (draggedTask && targetDateISO && draggedTask.dueDate !== targetDateISO) {
      onMoveDate(draggedTask.id, targetDateISO);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveTask(null)}
    >
      <div className="flex gap-4 overflow-x-auto pb-4 items-start">
        {/* Coluna condicional de atrasadas de semanas anteriores para não perder nada */}
        {overdueOutsideWeek.length > 0 && (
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
                {String(overdueOutsideWeek.length).padStart(2, '0')}
              </span>
            </div>

            <div className="flex-1 p-3 space-y-2.5 overflow-y-auto">
              {overdueOutsideWeek.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onEdit={onEditTask}
                  onDelete={onDeleteTask}
                  onCycleStatus={onCycleStatus}
                  onAddComment={onAddComment}
                  onUpdateComment={onUpdateComment}
                  onDeleteComment={onDeleteComment}
                  dragIdPrefix="day-card"
                />
              ))}
            </div>
          </section>
        )}

        {/* As 7 colunas dos dias da semana */}
        {weekDays.map((day) => (
          <DayColumn
            key={day.iso}
            day={day}
            tasks={tasks.filter((t) => t.dueDate === day.iso)}
            onQuickAdd={onQuickAdd}
            onOpenNewTask={onOpenNewTask}
            onEditTask={onEditTask}
            onDeleteTask={onDeleteTask}
            onCycleStatus={onCycleStatus}
            onAddComment={onAddComment}
            onUpdateComment={onUpdateComment}
            onDeleteComment={onDeleteComment}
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
