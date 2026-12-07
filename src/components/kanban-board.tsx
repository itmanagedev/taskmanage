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
import { CheckCircle2, Circle, Clock, Plus } from 'lucide-react';
import { STATUS_COLUMNS, StatusColumnConfig, Task, TaskStatus } from '@/src/types/task';
import { TaskCard } from '@/src/components/task-card';
import { getTodayISO } from '@/src/utils/date-utils';

export interface KanbanBoardProps {
  /** Lista de tarefas já filtradas pelo dia/busca ativos */
  tasks: Task[];
  /** Data padrão aplicada ao criar rapidamente uma tarefa dentro da coluna */
  defaultDueDate: string;
  /** Callback ao mover uma tarefa para outra coluna de status */
  onMoveStatus: (taskId: string, newStatus: TaskStatus) => void;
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

interface StatusColumnProps {
  column: StatusColumnConfig;
  tasks: Task[];
  defaultDueDate: string;
  onQuickAdd: (title: string, status: TaskStatus, dueDate: string) => void;
  onOpenNewTask: (status: TaskStatus, dueDate?: string) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (id: string) => void;
  onCycleStatus: (id: string) => void;
  onAddComment: (taskId: string, content: string) => void;
  onUpdateComment: (taskId: string, commentId: string, content: string) => void;
  onDeleteComment: (taskId: string, commentId: string) => void;
}

function getColumnHeaderIcon(status: TaskStatus) {
  switch (status) {
    case TaskStatus.IN_PROGRESS:
      return <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />;
    case TaskStatus.DONE:
      return (
        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
      );
    case TaskStatus.TODO:
    default:
      return <Circle className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />;
  }
}

/** Coluna individual de status receptora de arrastar e soltar */
function StatusColumn({
  column,
  tasks,
  defaultDueDate,
  onQuickAdd,
  onOpenNewTask,
  onEditTask,
  onDeleteTask,
  onCycleStatus,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
}: StatusColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `status:${column.id}`,
    data: { status: column.id },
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

  // Ordena tarefas por data mais próxima primeiro
  const sortedTasks = [...tasks].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return (
    <section
      ref={setNodeRef}
      aria-label={`Coluna ${column.label}`}
      className={`flex flex-col rounded-xl bg-[var(--bg-subtle)] border transition-colors duration-150 min-h-[420px] ${
        isOver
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
            {String(sortedTasks.length).padStart(2, '0')}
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

      {/* Lista de cartões */}
      <div className="flex-1 p-3 space-y-2.5 overflow-y-auto">
        {sortedTasks.length === 0 && !isAdding ? (
          <div className="py-10 px-4 text-center">
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">{column.emptyText}</p>
            <button
              type="button"
              onClick={() => setIsAdding(true)}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)] hover:underline whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded px-2 py-1"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Adicionar tarefa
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
              dragIdPrefix="status-card"
            />
          ))
        )}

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
          sortedTasks.length > 0 && (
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
 * com suporte completo a arrastar e soltar entre colunas.
 */
export function KanbanBoard({
  tasks,
  defaultDueDate,
  onMoveStatus,
  onQuickAdd,
  onOpenNewTask,
  onEditTask,
  onDeleteTask,
  onCycleStatus,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
}: KanbanBoardProps) {
  const [activeTask, setActiveTask] = useState<Task | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor)
  );

  const handleDragStart = (event: DragStartEvent) => {
    const draggedTask = event.active.data.current?.task as Task | undefined;
    if (draggedTask) setActiveTask(draggedTask);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTask(null);
    const { active, over } = event;
    if (!over) return;

    const draggedTask = active.data.current?.task as Task | undefined;
    const targetStatus = over.data.current?.status as TaskStatus | undefined;

    if (draggedTask && targetStatus && draggedTask.status !== targetStatus) {
      onMoveStatus(draggedTask.id, targetStatus);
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
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {STATUS_COLUMNS.map((column) => (
          <StatusColumn
            key={column.id}
            column={column}
            tasks={tasks.filter((t) => t.status === column.id)}
            defaultDueDate={defaultDueDate}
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
