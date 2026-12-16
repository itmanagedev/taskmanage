import { Task, TaskStatus } from '@/src/types/task';

const ORDER_STEP = 1000;
const MIN_GAP = 0.01;
const MAX_ABS_ORDER = 999_999_999;

function clampOrder(val: number): number {
  if (!Number.isFinite(val)) return ORDER_STEP;
  return Math.max(-MAX_ABS_ORDER, Math.min(MAX_ABS_ORDER, val));
}

/**
 * Ordena tarefas dentro de uma coluna de Status:
 * respeita `order` manual quando presente, com fallback determinístico por data e criação.
 */
export function sortTasksForStatusColumn(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const aHas = typeof a.order === 'number';
    const bHas = typeof b.order === 'number';
    if (aHas && bHas && a.order !== b.order) {
      return (a.order as number) - (b.order as number);
    }
    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    const dateCmp = a.dueDate.localeCompare(b.dueDate);
    if (dateCmp !== 0) return dateCmp;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/**
 * Ordena tarefas dentro de uma coluna de Dia:
 * respeita `order` manual quando presente, com fallback por status (Em andamento -> A fazer -> Concluído).
 */
export function sortTasksForDayColumn(tasks: Task[]): Task[] {
  const statusWeight: Record<TaskStatus, number> = {
    [TaskStatus.IN_PROGRESS]: 0,
    [TaskStatus.TODO]: 1,
    [TaskStatus.DONE]: 2,
  };
  return [...tasks].sort((a, b) => {
    const aHas = typeof a.order === 'number';
    const bHas = typeof b.order === 'number';
    if (aHas && bHas && a.order !== b.order) {
      return (a.order as number) - (b.order as number);
    }
    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    const weightDiff = statusWeight[a.status] - statusWeight[b.status];
    if (weightDiff !== 0) return weightDiff;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export interface ComputedOrderResult {
  /** Novo valor de `order` para o cartão movido */
  order: number;
  /** Atualizações opcionais de rebalanceamento quando os vizinhos ainda não possuem `order` ou colidem */
  rebalanceUpdates?: { id: string; order: number }[];
}

/**
 * Calcula a nova posição `order` ao inserir um cartão em `targetIndex` dentro da lista ordenada
 * de vizinhos (já sem o cartão arrastado). Usa ponto médio para gravar apenas 1 documento na maioria dos casos.
 */
export function computeInsertedOrder(
  orderedSiblings: Task[],
  draggedTaskId: string,
  targetIndex: number
): ComputedOrderResult {
  const safeIndex = Math.max(0, Math.min(targetIndex, orderedSiblings.length));

  if (orderedSiblings.length === 0) {
    return { order: ORDER_STEP };
  }

  const prev = safeIndex > 0 ? orderedSiblings[safeIndex - 1] : undefined;
  const next = safeIndex < orderedSiblings.length ? orderedSiblings[safeIndex] : undefined;

  const prevOrder = typeof prev?.order === 'number' ? prev.order : null;
  const nextOrder = typeof next?.order === 'number' ? next.order : null;

  // Inserção no início
  if (!prev && nextOrder !== null) {
    const candidate = clampOrder(nextOrder - ORDER_STEP);
    if (nextOrder - candidate >= MIN_GAP) {
      return { order: candidate };
    }
  }

  // Inserção no fim
  if (!next && prevOrder !== null) {
    const candidate = clampOrder(prevOrder + ORDER_STEP);
    if (candidate - prevOrder >= MIN_GAP) {
      return { order: candidate };
    }
  }

  // Inserção entre dois cartões que já possuem `order` válido
  if (prev && next && prevOrder !== null && nextOrder !== null) {
    if (nextOrder - prevOrder >= MIN_GAP * 2) {
      const mid = clampOrder(Number(((prevOrder + nextOrder) / 2).toFixed(4)));
      if (mid > prevOrder && mid < nextOrder) {
        return { order: mid };
      }
    }
  }

  // Rebalanceamento limpo da coluna quando cartões legados ainda não têm `order` ou o espaço esgotou
  const fullIds = orderedSiblings.map((t) => t.id);
  fullIds.splice(safeIndex, 0, draggedTaskId);

  const rebalanceUpdates: { id: string; order: number }[] = [];
  let movedOrder = ORDER_STEP;

  fullIds.forEach((id, idx) => {
    const newOrder = (idx + 1) * ORDER_STEP;
    if (id === draggedTaskId) {
      movedOrder = newOrder;
    } else {
      const existing = orderedSiblings.find((t) => t.id === id);
      if (existing?.order !== newOrder) {
        rebalanceUpdates.push({ id, order: newOrder });
      }
    }
  });

  return {
    order: movedOrder,
    rebalanceUpdates: rebalanceUpdates.length > 0 ? rebalanceUpdates : undefined,
  };
}
