import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { createSeedTasks } from '@/src/data/seed-tasks';
import { OperationType, db, handleFirestoreError } from '@/src/services/firebase';
import {
  Task,
  TaskComment,
  TaskFormValues,
  TaskPriority,
  TaskStatus,
} from '@/src/types/task';
import { getTodayISO } from '@/src/utils/date-utils';

const MAX_TITLE_LEN = 200;
const MAX_DESC_LEN = 2000;
const MAX_COMMENTS = 50;
const MAX_COMMENT_LEN = 1000;
const MAX_AUTHOR_LEN = 120;

export interface ToastFeedback {
  id: string;
  message: string;
  undoTask?: Task;
}

export interface MoveTaskParams {
  /** Novo status (quando movido entre colunas de status) */
  status?: TaskStatus;
  /** Nova data YYYY-MM-DD (quando movido entre colunas de dias) */
  dueDate?: string;
  /** Nova posição numérica do cartão */
  order: number;
  /** Atualizações opcionais de rebalanceamento da coluna de destino */
  rebalanceUpdates?: { id: string; order: number }[];
}

export interface UseTasksReturn {
  tasks: Task[];
  isLoading: boolean;
  error: string | null;
  toast: ToastFeedback | null;
  dismissToast: () => void;
  clearError: () => void;
  addTask: (values: TaskFormValues) => Promise<void>;
  quickAddTask: (title: string, status: TaskStatus, dueDate?: string) => Promise<void>;
  updateTask: (id: string, values: Partial<TaskFormValues>) => Promise<void>;
  moveTask: (id: string, params: MoveTaskParams) => Promise<void>;
  moveTaskStatus: (id: string, newStatus: TaskStatus) => Promise<void>;
  moveTaskDate: (id: string, newDate: string) => Promise<void>;
  cycleTaskStatus: (id: string) => Promise<void>;
  addComment: (taskId: string, content: string, author?: string) => Promise<void>;
  updateComment: (taskId: string, commentId: string, content: string) => Promise<void>;
  deleteComment: (taskId: string, commentId: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  undoDelete: () => Promise<void>;
  resetDemoTasks: () => Promise<void>;
  exportTasksJSON: () => void;
}

/** Gera identificador compatível com o padrão ^[a-zA-Z0-9_-]+$ exigido pelas regras */
function generateSafeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`.slice(0, 128);
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`.slice(0, 128);
}

/** Converte Timestamp do Firestore ou string ISO em ISO string segura */
function timestampToISO(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: unknown }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

/** Saneia array de comentários garantindo aderência exata ao blueprint e firestore.rules */
function sanitizeComments(comments: TaskComment[]): TaskComment[] {
  return comments.slice(0, MAX_COMMENTS).map((c) => {
    const clean: TaskComment = {
      id: (c.id || generateSafeId('comment')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128),
      author: (c.author.trim() || 'Você').slice(0, MAX_AUTHOR_LEN),
      content: c.content.trim().slice(0, MAX_COMMENT_LEN),
      createdAt: (c.createdAt || new Date().toISOString()).slice(0, 40),
    };
    if (c.updatedAt) {
      clean.updatedAt = c.updatedAt.slice(0, 40);
    }
    return clean;
  });
}

/** Valida data YYYY-MM-DD garantindo conformidade com o padrão do blueprint */
function sanitizeDateISO(dateStr?: string): string {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  return getTodayISO();
}

/**
 * Hook de gerenciamento de tarefas Kanban isolado por usuário no Firebase Firestore
 * (`/users/{uid}/tasks`). Cada usuário autenticado só lê e grava suas próprias tarefas.
 */
export function useTasks(user: User | null, profileReady: boolean): UseTasksReturn {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastFeedback | null>(null);

  const uid = user?.uid ?? null;
  const defaultAuthor = (
    user?.displayName?.trim() ||
    user?.email?.split('@')[0] ||
    'Você'
  ).slice(0, MAX_AUTHOR_LEN);

  const showToast = useCallback((message: string, undoTask?: Task) => {
    const toastId = `toast-${Date.now()}`;
    setToast({ id: toastId, message, undoTask });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Assina em tempo real exclusivamente a subcoleção `/users/{uid}/tasks` do usuário autenticado
  useEffect(() => {
    if (!uid || !profileReady) {
      setTasks([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    const collectionPath = `users/${uid}/tasks`;
    const tasksQuery = query(
      collection(db, 'users', uid, 'tasks'),
      where('ownerId', '==', uid),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      tasksQuery,
      (snapshot) => {
        const loaded: Task[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          const rawComments = Array.isArray(data.comments) ? data.comments : [];
          const comments: TaskComment[] = rawComments
            .filter((item): item is TaskComment => {
              return Boolean(
                item &&
                  typeof item === 'object' &&
                  typeof item.id === 'string' &&
                  typeof item.content === 'string'
              );
            })
            .map((c) => {
              const mapped: TaskComment = {
                id: c.id,
                author: typeof c.author === 'string' ? c.author : 'Você',
                content: c.content,
                createdAt:
                  typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
              };
              if (typeof c.updatedAt === 'string') {
                mapped.updatedAt = c.updatedAt;
              }
              return mapped;
            });

          return {
            id: typeof data.id === 'string' ? data.id : docSnap.id,
            title: typeof data.title === 'string' ? data.title : 'Sem título',
            description: typeof data.description === 'string' ? data.description : '',
            status:
              data.status === TaskStatus.IN_PROGRESS || data.status === TaskStatus.DONE
                ? data.status
                : TaskStatus.TODO,
            dueDate: sanitizeDateISO(typeof data.dueDate === 'string' ? data.dueDate : undefined),
            priority:
              data.priority === TaskPriority.HIGH || data.priority === TaskPriority.LOW
                ? data.priority
                : TaskPriority.MEDIUM,
            comments,
            order: typeof data.order === 'number' && Number.isFinite(data.order) ? data.order : undefined,
            createdAt: timestampToISO(data.createdAt),
            updatedAt: timestampToISO(data.updatedAt),
          };
        });

        loaded.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setTasks(loaded);
        setIsLoading(false);
        setError(null);
      },
      (err) => {
        setIsLoading(false);
        setError('Não foi possível sincronizar suas tarefas com a nuvem.');
        try {
          handleFirestoreError(err, OperationType.LIST, collectionPath);
        } catch {
          // Já logado de forma estruturada por handleFirestoreError
        }
      }
    );

    return unsubscribe;
  }, [uid, profileReady]);

  const addTask = useCallback(
    async (values: TaskFormValues): Promise<void> => {
      if (!uid) return;
      const cleanTitle = values.title.trim().slice(0, MAX_TITLE_LEN);
      if (!cleanTitle) return;

      const taskId = generateSafeId('task');
      const path = `users/${uid}/tasks/${taskId}`;
      const sameStatusOrders = tasks
        .filter((t) => t.status === values.status && typeof t.order === 'number')
        .map((t) => t.order as number);
      const nextOrder =
        sameStatusOrders.length > 0 ? Math.max(...sameStatusOrders) + 1000 : 1000;

      try {
        await setDoc(doc(db, 'users', uid, 'tasks', taskId), {
          id: taskId,
          ownerId: uid,
          title: cleanTitle,
          description: values.description.trim().slice(0, MAX_DESC_LEN),
          status: values.status,
          dueDate: sanitizeDateISO(values.dueDate),
          priority: values.priority || TaskPriority.MEDIUM,
          comments: [],
          order: nextOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Tarefa salva na sua conta.');
      } catch (err) {
        setError('Não foi possível criar a tarefa.');
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid, tasks, showToast]
  );

  const quickAddTask = useCallback(
    async (title: string, status: TaskStatus, dueDate?: string): Promise<void> => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return;
      await addTask({
        title: cleanTitle,
        description: '',
        status,
        dueDate: sanitizeDateISO(dueDate),
        priority: TaskPriority.MEDIUM,
      });
    },
    [addTask]
  );

  const updateTask = useCallback(
    async (id: string, values: Partial<TaskFormValues>): Promise<void> => {
      if (!uid) return;
      const existing = tasks.find((t) => t.id === id);
      if (!existing) return;

      const path = `users/${uid}/tasks/${id}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'tasks', id), {
          title: (values.title !== undefined ? values.title.trim() : existing.title).slice(
            0,
            MAX_TITLE_LEN
          ),
          description: (
            values.description !== undefined ? values.description.trim() : existing.description
          ).slice(0, MAX_DESC_LEN),
          status: values.status ?? existing.status,
          dueDate: sanitizeDateISO(values.dueDate ?? existing.dueDate),
          priority: values.priority ?? existing.priority,
          updatedAt: serverTimestamp(),
        });
        showToast('Tarefa atualizada.');
      } catch (err) {
        setError('Não foi possível atualizar a tarefa.');
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, tasks, showToast]
  );

  /**
   * Move e/ou reordena um cartão entre colunas ou entre cartões vizinhos
   * com atualização otimista imediata na interface e persistência no Firestore.
   */
  const moveTask = useCallback(
    async (id: string, params: MoveTaskParams): Promise<void> => {
      if (!uid) return;
      const existing = tasks.find((t) => t.id === id);
      if (!existing) return;

      const nextStatus = params.status ?? existing.status;
      const nextDate = params.dueDate ? sanitizeDateISO(params.dueDate) : existing.dueDate;
      const safeOrder = Math.max(-999_999_999, Math.min(999_999_999, params.order));

      const statusChanged = nextStatus !== existing.status;
      const dateChanged = nextDate !== existing.dueDate;
      const orderChanged = existing.order !== safeOrder;
      const hasRebalance = Boolean(params.rebalanceUpdates && params.rebalanceUpdates.length > 0);

      if (!statusChanged && !dateChanged && !orderChanged && !hasRebalance) return;

      // Atualização otimista imediata para fluidez sem salto visual
      const rebalanceMap = new Map<string, number>();
      if (params.rebalanceUpdates) {
        for (const item of params.rebalanceUpdates) {
          rebalanceMap.set(item.id, Math.max(-999_999_999, Math.min(999_999_999, item.order)));
        }
      }

      setTasks((prev) =>
        prev.map((task) => {
          if (task.id === id) {
            return {
              ...task,
              status: nextStatus,
              dueDate: nextDate,
              order: safeOrder,
            };
          }
          const rebalanced = rebalanceMap.get(task.id);
          if (rebalanced !== undefined) {
            return { ...task, order: rebalanced };
          }
          return task;
        })
      );

      // Monta payload estritamente aderente às ações permitidas em firestore.rules
      const payload: Record<string, unknown> = {
        order: safeOrder,
        updatedAt: serverTimestamp(),
      };
      if (statusChanged) {
        payload.status = nextStatus;
      } else if (dateChanged) {
        payload.dueDate = nextDate;
      }

      const path = `users/${uid}/tasks/${id}`;
      try {
        if (rebalanceMap.size > 0) {
          const batch = writeBatch(db);
          batch.update(doc(db, 'users', uid, 'tasks', id), payload);
          for (const [siblingId, siblingOrder] of rebalanceMap.entries()) {
            batch.update(doc(db, 'users', uid, 'tasks', siblingId), {
              order: siblingOrder,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } else {
          await updateDoc(doc(db, 'users', uid, 'tasks', id), payload);
        }

        if (dateChanged) {
          showToast('Data da tarefa reagendada.');
        }
      } catch (err) {
        setError('Não foi possível mover a tarefa.');
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, tasks, showToast]
  );

  const moveTaskStatus = useCallback(
    async (id: string, newStatus: TaskStatus): Promise<void> => {
      if (!uid) return;
      const existing = tasks.find((t) => t.id === id);
      if (!existing || existing.status === newStatus) return;

      setTasks((prev) =>
        prev.map((task) => (task.id === id ? { ...task, status: newStatus } : task))
      );

      const path = `users/${uid}/tasks/${id}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'tasks', id), {
          status: newStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        setError('Não foi possível atualizar o status da tarefa.');
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, tasks]
  );

  const moveTaskDate = useCallback(
    async (id: string, newDate: string): Promise<void> => {
      if (!uid) return;
      const cleanDate = sanitizeDateISO(newDate);
      const existing = tasks.find((t) => t.id === id);
      if (!existing || existing.dueDate === cleanDate) return;

      setTasks((prev) =>
        prev.map((task) => (task.id === id ? { ...task, dueDate: cleanDate } : task))
      );

      const path = `users/${uid}/tasks/${id}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'tasks', id), {
          dueDate: cleanDate,
          updatedAt: serverTimestamp(),
        });
        showToast('Data da tarefa reagendada.');
      } catch (err) {
        setError('Não foi possível reagendar a tarefa.');
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, tasks, showToast]
  );

  const cycleTaskStatus = useCallback(
    async (id: string): Promise<void> => {
      const existing = tasks.find((t) => t.id === id);
      if (!existing) return;
      let nextStatus = TaskStatus.IN_PROGRESS;
      if (existing.status === TaskStatus.TODO) nextStatus = TaskStatus.IN_PROGRESS;
      else if (existing.status === TaskStatus.IN_PROGRESS) nextStatus = TaskStatus.DONE;
      else nextStatus = TaskStatus.TODO;
      await moveTaskStatus(id, nextStatus);
    },
    [tasks, moveTaskStatus]
  );

  const addComment = useCallback(
    async (taskId: string, content: string, author?: string): Promise<void> => {
      if (!uid) return;
      const cleanContent = content.trim().slice(0, MAX_COMMENT_LEN);
      if (!cleanContent) return;

      const existing = tasks.find((t) => t.id === taskId);
      if (!existing) return;

      if (existing.comments.length >= MAX_COMMENTS) {
        setError(`Limite máximo de ${MAX_COMMENTS} comentários por tarefa atingido.`);
        return;
      }

      const newComment: TaskComment = {
        id: generateSafeId('comment'),
        author: (author?.trim() || defaultAuthor).slice(0, MAX_AUTHOR_LEN),
        content: cleanContent,
        createdAt: new Date().toISOString(),
      };

      const path = `users/${uid}/tasks/${taskId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
          comments: sanitizeComments([...existing.comments, newComment]),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        setError('Não foi possível salvar o comentário.');
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, tasks, defaultAuthor]
  );

  const updateComment = useCallback(
    async (taskId: string, commentId: string, content: string): Promise<void> => {
      if (!uid) return;
      const cleanContent = content.trim().slice(0, MAX_COMMENT_LEN);
      if (!cleanContent) return;

      const existing = tasks.find((t) => t.id === taskId);
      if (!existing) return;

      const nowISO = new Date().toISOString();
      const nextComments = sanitizeComments(
        existing.comments.map((comment) =>
          comment.id === commentId
            ? { ...comment, content: cleanContent, updatedAt: nowISO }
            : comment
        )
      );

      const path = `users/${uid}/tasks/${taskId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
          comments: nextComments,
          updatedAt: serverTimestamp(),
        });
        showToast('Comentário atualizado.');
      } catch (err) {
        setError('Não foi possível editar o comentário.');
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, tasks, showToast]
  );

  const deleteComment = useCallback(
    async (taskId: string, commentId: string): Promise<void> => {
      if (!uid) return;
      const existing = tasks.find((t) => t.id === taskId);
      if (!existing) return;

      const nextComments = sanitizeComments(
        existing.comments.filter((comment) => comment.id !== commentId)
      );

      const path = `users/${uid}/tasks/${taskId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
          comments: nextComments,
          updatedAt: serverTimestamp(),
        });
        showToast('Comentário removido.');
      } catch (err) {
        setError('Não foi possível remover o comentário.');
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, tasks, showToast]
  );

  const deleteTask = useCallback(
    async (id: string): Promise<void> => {
      if (!uid) return;
      const existing = tasks.find((t) => t.id === id);
      if (!existing) return;

      const path = `users/${uid}/tasks/${id}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'tasks', id));
        showToast('Tarefa removida.', existing);
      } catch (err) {
        setError('Não foi possível excluir a tarefa.');
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid, tasks, showToast]
  );

  const undoDelete = useCallback(async (): Promise<void> => {
    if (!uid || !toast?.undoTask) return;
    const restored = toast.undoTask;
    const safeId = restored.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || generateSafeId('task');
    const path = `users/${uid}/tasks/${safeId}`;
    try {
      await setDoc(doc(db, 'users', uid, 'tasks', safeId), {
        id: safeId,
        ownerId: uid,
        title: restored.title.slice(0, MAX_TITLE_LEN),
        description: restored.description.slice(0, MAX_DESC_LEN),
        status: restored.status,
        dueDate: sanitizeDateISO(restored.dueDate),
        priority: restored.priority,
        comments: sanitizeComments(restored.comments),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setToast(null);
    } catch (err) {
      setError('Não foi possível restaurar a tarefa.');
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }, [uid, toast]);

  /** Ação explícita do usuário para adicionar exemplos práticos na conta atual */
  const resetDemoTasks = useCallback(async (): Promise<void> => {
    if (!uid) return;
    const seeds = createSeedTasks().slice(0, 5);
    const path = `users/${uid}/tasks`;
    try {
      const batch = writeBatch(db);
      for (const seed of seeds) {
        const newId = generateSafeId('demo');
        const ref = doc(db, 'users', uid, 'tasks', newId);
        batch.set(ref, {
          id: newId,
          ownerId: uid,
          title: seed.title.slice(0, MAX_TITLE_LEN),
          description: seed.description.slice(0, MAX_DESC_LEN),
          status: seed.status,
          dueDate: sanitizeDateISO(seed.dueDate),
          priority: seed.priority,
          comments: sanitizeComments(
            seed.comments.map((c) => ({
              ...c,
              id: generateSafeId('comment'),
              author: defaultAuthor,
            }))
          ),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('Exemplos adicionados à sua conta.');
    } catch (err) {
      setError('Não foi possível adicionar as atividades de exemplo.');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }, [uid, defaultAuthor, showToast]);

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
    moveTask,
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
