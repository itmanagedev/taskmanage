/**
 * Tipos e enums centrais do gerenciamento de tarefas no DiaKanban.
 */

export enum TaskStatus {
  TODO = 'todo',
  IN_PROGRESS = 'in_progress',
  DONE = 'done',
}

export enum TaskPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
}

export enum ViewMode {
  KANBAN_STATUS = 'kanban_status',
  KANBAN_DAYS = 'kanban_days',
  TODAY = 'today',
  AGENDA = 'agenda',
  COMPLETED = 'completed',
  ADMIN_USERS = 'admin_users',
}

export interface TaskComment {
  /** Identificador único do comentário */
  id: string;
  /** Autor que registrou a ação */
  author: string;
  /** Texto do comentário da ação na atividade */
  content: string;
  /** Timestamp ISO de criação do comentário */
  createdAt: string;
  /** Timestamp ISO da última edição do comentário, quando editado */
  updatedAt?: string;
}

export interface Task {
  /** Identificador único da tarefa */
  id: string;
  /** Título objetivo da atividade */
  title: string;
  /** Descrição ou anotações complementares */
  description: string;
  /** Status atual da atividade no fluxo Kanban */
  status: TaskStatus;
  /** Data programada no formato ISO local YYYY-MM-DD */
  dueDate: string;
  /** Nível de prioridade opcional para ordenação mental */
  priority: TaskPriority;
  /** Histórico de comentários das ações registradas na atividade */
  comments: TaskComment[];
  /** Posição numérica opcional para ordenação manual nas colunas do Kanban */
  order?: number;
  /** Timestamp ISO de criação */
  createdAt: string;
  /** Timestamp ISO da última atualização */
  updatedAt: string;
}

export interface TaskFormValues {
  title: string;
  description: string;
  status: TaskStatus;
  dueDate: string;
  priority: TaskPriority;
}

/** Filtro de dia ativo na faixa de dias: 'all', 'overdue', ou uma data 'YYYY-MM-DD' */
export type DayFilterValue = 'all' | 'overdue' | string;

/** Configuração visual e semântica das colunas de status */
export interface StatusColumnConfig {
  id: TaskStatus;
  label: string;
  shortLabel: string;
  description: string;
  emptyText: string;
}

export const STATUS_COLUMNS: StatusColumnConfig[] = [
  {
    id: TaskStatus.TODO,
    label: 'A Fazer',
    shortLabel: 'A Fazer',
    description: 'Atividades planejadas aguardando início',
    emptyText: 'Nenhuma atividade pendente neste período.',
  },
  {
    id: TaskStatus.IN_PROGRESS,
    label: 'Em Andamento',
    shortLabel: 'Em Andamento',
    description: 'Atividades em execução no momento',
    emptyText: 'Arraste uma tarefa para cá ao começar.',
  },
  {
    id: TaskStatus.DONE,
    label: 'Concluído',
    shortLabel: 'Concluído',
    description: 'Atividades finalizadas e entregues',
    emptyText: 'As tarefas finalizadas aparecerão aqui.',
  },
];

export const STATUS_LABELS: Record<TaskStatus, string> = {
  [TaskStatus.TODO]: 'A Fazer',
  [TaskStatus.IN_PROGRESS]: 'Em Andamento',
  [TaskStatus.DONE]: 'Concluído',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  [TaskPriority.LOW]: 'Baixa',
  [TaskPriority.MEDIUM]: 'Média',
  [TaskPriority.HIGH]: 'Alta',
};
