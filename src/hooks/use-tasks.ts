import { useCallback, useEffect, useState } from 'react';
import { createSeedTasks } from '@/src/data/seed-tasks';
import { Task, TaskComment, TaskFormValues, TaskPriority, TaskStatus } from '@/src/types/task';
import { getTodayISO } from '@/src/utils/date-utils';

const STORAGE_KEY = 'diakanban:tasks:v1';

export interface ToastFeedback {
  id: string;
  message: string;
  undoTask?: Task;
}

export interface UseTasksReturn {
  tasks: Task[];
  isLoading: boolean;
  error: string | null;
  toast: ToastFeedback | null;
  dismissToast: () => void;
  clearError: () => void;
  addTask: (values: TaskFormValues) => Task;
  quickAddTask: (title: string, status: TaskStatus, dueDate?: string) => Task | null;
  updateTask: (id: string, values: Partial<TaskFormValues>) => void;
  moveTaskStatus: (id: string, newStatus: TaskStatus) => void;
  moveTaskDate: (id: string, newDate: string) => void;
  cycleTaskStatus: (id: string) => void;
  addComment: (taskId: string, content: string, author?: string) => void;
  updateComment: (taskId: string, commentId: string, content: string) => void;
  deleteComment: (taskId: string, commentId: string) => void;
  deleteTask: (id: string) => void;
  undoDelete: () => void;
  resetDemoTasks: () => void;
  exportTasksJSON: () => void;
}

/** Valida se o dado lido do armazenamento local possui a estrutura de uma tarefa */
function isValidTask(item: unknown): item is Task {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.dueDate === 'string' &&
    (candidate.status === TaskStatus.TODO ||
      candidate.status === TaskStatus.IN_PROGRESS ||
      candidate.status === TaskStatus.DONE)
  );
}

/** Normaliza comentários salvos garantindo compatibilidade com tarefas antigas */
function normalizeComments(raw: unknown): TaskComment[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is TaskComment => {
    if (!item || typeof item !== 'object') return false;
    const c = item as Record<string, unknown>;
    return (
      typeof c.id === 'string' &&
      typeof c.author === 'string' &&
      typeof c.content === 'string' &&
      typeof c.createdAt === 'string'
    );
  });
}

/** Gera identificador único seguro para tarefas ou comentários */
function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Hook responsável pelo estado e persistência local das tarefas do Kanban.
 */
export function useTasks(): UseTasksReturn {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastFeedback | null>(null);

  const showToast = useCallback((message: string, undoTask?: Task) => {
    const toastId = `toast-${Date.now()}`;
    setToast({ id: toastId, message, undoTask });
  }, []);

  // Limpa o toast automaticamente após 4,5 segundos
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Carregamento inicial a partir do localStorage
  useEffect(() => {
    let active = true;
    const loadTimer = window.setTimeout(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) {
          const seeded = createSeedTasks();
          setTasks(seeded);
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        } else {
          const parsed: unknown = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const valid = parsed.filter(isValidTask).map((task) => ({
              ...task,
              comments: normalizeComments((task as Partial<Task>).comments),
            }));
            setTasks(valid);
          } else {
            throw new Error('Formato de dados inválido no armazenamento local.');
          }
        }
        setError(null);
      } catch (err) {
        console.error('Erro ao carregar tarefas:', err);
        setError('Não foi possível recuperar os dados salvos. Carregamos as atividades iniciais.');
        setTasks(createSeedTasks());
      } finally {
        if (active) setIsLoading(false);
      }
    }, 120);

    return () => {
      active = false;
      window.clearTimeout(loadTimer);
    };
  }, []);

  // Persiste automaticamente qualquer alteração após o carregamento inicial
  const persistTasks = useCallback((nextTasks: Task[]) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextTasks));
      setError(null);
    } catch (err) {
      console.error('Erro ao salvar tarefas:', err);
      setError('Não foi possível salvar no navegador. Verifique o espaço disponível.');
    }
  }, []);

  const addTask = useCallback(
    (values: TaskFormValues): Task => {
      const now = new Date().toISOString();
      const newTask: Task = {
        id: generateId('task'),
        title: values.title.trim(),
        description: values.description.trim(),
        status: values.status,
        dueDate: values.dueDate || getTodayISO(),
        priority: values.priority || TaskPriority.MEDIUM,
        comments: [],
        createdAt: now,
        updatedAt: now,
      };
      setTasks((prev) => {
        const next = [newTask, ...prev];
        persistTasks(next);
        return next;
      });
      showToast('Tarefa criada com sucesso.');
      return newTask;
    },
    [persistTasks, showToast]
  );

  const quickAddTask = useCallback(
    (title: string, status: TaskStatus, dueDate?: string): Task | null => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return null;
      return addTask({
        title: cleanTitle,
        description: '',
        status,
        dueDate: dueDate || getTodayISO(),
        priority: TaskPriority.MEDIUM,
      });
    },
    [addTask]
  );

  const updateTask = useCallback(
    (id: string, values: Partial<TaskFormValues>) => {
      const now = new Date().toISOString();
      setTasks((prev) => {
        const next = prev.map((task) =>
          task.id === id
            ? {
                ...task,
                ...values,
                title: values.title !== undefined ? values.title.trim() : task.title,
                description:
                  values.description !== undefined ? values.description.trim() : task.description,
                updatedAt: now,
              }
            : task
        );
        persistTasks(next);
        return next;
      });
      showToast('Tarefa atualizada.');
    },
    [persistTasks, showToast]
  );

  const moveTaskStatus = useCallback(
    (id: string, newStatus: TaskStatus) => {
      const now = new Date().toISOString();
      setTasks((prev) => {
        const target = prev.find((t) => t.id === id);
        if (!target || target.status === newStatus) return prev;
        const next = prev.map((task) =>
          task.id === id ? { ...task, status: newStatus, updatedAt: now } : task
        );
        persistTasks(next);
        return next;
      });
    },
    [persistTasks]
  );

  const moveTaskDate = useCallback(
    (id: string, newDate: string) => {
      const now = new Date().toISOString();
      setTasks((prev) => {
        const target = prev.find((t) => t.id === id);
        if (!target || target.dueDate === newDate) return prev;
        const next = prev.map((task) =>
          task.id === id ? { ...task, dueDate: newDate, updatedAt: now } : task
        );
        persistTasks(next);
        return next;
      });
      showToast('Data da tarefa reagendada.');
    },
    [persistTasks, showToast]
  );

  const cycleTaskStatus = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      setTasks((prev) => {
        const next = prev.map((task) => {
          if (task.id !== id) return task;
          let nextStatus = TaskStatus.IN_PROGRESS;
          if (task.status === TaskStatus.TODO) nextStatus = TaskStatus.IN_PROGRESS;
          else if (task.status === TaskStatus.IN_PROGRESS) nextStatus = TaskStatus.DONE;
          else nextStatus = TaskStatus.TODO;
          return { ...task, status: nextStatus, updatedAt: now };
        });
        persistTasks(next);
        return next;
      });
    },
    [persistTasks]
  );

  const addComment = useCallback(
    (taskId: string, content: string, author = 'Você') => {
      const cleanContent = content.trim();
      if (!cleanContent) return;
      const now = new Date().toISOString();
      const newComment: TaskComment = {
        id: generateId('comment'),
        author: author.trim() || 'Você',
        content: cleanContent,
        createdAt: now,
      };
      setTasks((prev) => {
        const next = prev.map((task) =>
          task.id === taskId
            ? {
                ...task,
                comments: [...task.comments, newComment],
                updatedAt: now,
              }
            : task
        );
        persistTasks(next);
        return next;
      });
    },
    [persistTasks]
  );

  const updateComment = useCallback(
    (taskId: string, commentId: string, content: string) => {
      const cleanContent = content.trim();
      if (!cleanContent) return;
      const now = new Date().toISOString();
      setTasks((prev) => {
        const next = prev.map((task) =>
          task.id === taskId
            ? {
                ...task,
                comments: task.comments.map((comment) =>
                  comment.id === commentId
                    ? { ...comment, content: cleanContent, updatedAt: now }
                    : comment
                ),
                updatedAt: now,
              }
            : task
        );
        persistTasks(next);
        return next;
      });
      showToast('Comentário atualizado.');
    },
    [persistTasks, showToast]
  );

  const deleteComment = useCallback(
    (taskId: string, commentId: string) => {
      const now = new Date().toISOString();
      setTasks((prev) => {
        const next = prev.map((task) =>
          task.id === taskId
            ? {
                ...task,
                comments: task.comments.filter((c) => c.id !== commentId),
                updatedAt: now,
              }
            : task
        );
        persistTasks(next);
        return next;
      });
      showToast('Comentário removido.');
    },
    [persistTasks, showToast]
  );

  const deleteTask = useCallback(
    (id: string) => {
      setTasks((prev) => {
        const target = prev.find((t) => t.id === id);
        if (!target) return prev;
        const next = prev.filter((t) => t.id !== id);
        persistTasks(next);
        showToast('Tarefa removida.', target);
        return next;
      });
    },
    [persistTasks, showToast]
  );

  const undoDelete = useCallback(() => {
    if (!toast?.undoTask) return;
    const restored = toast.undoTask;
    setTasks((prev) => {
      if (prev.some((t) => t.id === restored.id)) return prev;
      const next = [restored, ...prev];
      persistTasks(next);
      return next;
    });
    setToast(null);
  }, [persistTasks, toast]);

  const resetDemoTasks = useCallback(() => {
    const seeded = createSeedTasks();
    setTasks(seeded);
    persistTasks(seeded);
    showToast('Atividades de exemplo restauradas.');
  }, [persistTasks, showToast]);

  const exportTasksJSON = useCallback(() => {
    try {
      const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `diakanban-tarefas-${getTodayISO()}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast('Backup JSON exportado.');
    } catch (err) {
      console.error('Erro ao exportar JSON:', err);
      setError('Não foi possível exportar o arquivo de backup.');
    }
  }, [tasks, showToast]);

  const dismissToast = useCallback(() => setToast(null), []);
  const clearError = useCallback(() => setError(null), []);

  return {
    tasks,
    isLoading,
    error,
    toast,
    dismissToast,
    clearError,
    addTask,
    quickAddTask,
    updateTask,
    moveTaskStatus,
    moveTaskDate,
    cycleTaskStatus,
    addComment,
    updateComment,
    deleteComment,
    deleteTask,
    undoDelete,
    resetDemoTasks,
    exportTasksJSON,
  };
}
