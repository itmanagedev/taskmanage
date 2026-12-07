import { Task, TaskPriority, TaskStatus } from '@/src/types/task';
import { addDaysISO, getTodayISO } from '@/src/utils/date-utils';

/**
 * Gera tarefas iniciais de exemplo ancoradas na data atual
 * para que o usuário já visualize dias, status e datas no primeiro acesso.
 */
export function createSeedTasks(): Task[] {
  const today = getTodayISO();
  const nowISO = new Date().toISOString();

  return [
    {
      id: 'task-seed-1',
      title: 'Revisar pauta da reunião semanal',
      description: 'Validar prioridades da equipe e confirmar entregáveis da semana.',
      status: TaskStatus.IN_PROGRESS,
      dueDate: today,
      priority: TaskPriority.HIGH,
      comments: [
        {
          id: 'comment-seed-1',
          author: 'Você',
          content: 'Pauta inicial enviada para alinhamento; aguardando retorno sobre prazos.',
          createdAt: nowISO,
        },
      ],
      createdAt: nowISO,
      updatedAt: nowISO,
    },
    {
      id: 'task-seed-2',
      title: 'Responder e-mails pendentes de clientes',
      description: 'Retornar propostas enviadas e alinhar cronograma de atendimento.',
      status: TaskStatus.TODO,
      dueDate: today,
      priority: TaskPriority.MEDIUM,
      comments: [],
      createdAt: nowISO,
      updatedAt: nowISO,
    },
    {
      id: 'task-seed-3',
      title: 'Atualizar planilha de controle mensal',
      description: 'Conferir lançamentos recentes e consolidar resumo do mês.',
      status: TaskStatus.DONE,
      dueDate: today,
      priority: TaskPriority.LOW,
      comments: [
        {
          id: 'comment-seed-2',
          author: 'Você',
          content: 'Lançamentos conferidos e resumo consolidado na aba final.',
          createdAt: nowISO,
        },
      ],
      createdAt: nowISO,
      updatedAt: nowISO,
    },
    {
      id: 'task-seed-4',
      title: 'Enviar relatório de fechamento',
      description: 'Revisar indicadores finais antes de encaminhar por e-mail.',
      status: TaskStatus.TODO,
      dueDate: addDaysISO(today, -1),
      priority: TaskPriority.HIGH,
      comments: [],
      createdAt: nowISO,
      updatedAt: nowISO,
    },
    {
      id: 'task-seed-5',
      title: 'Planejar metas da próxima semana',
      description: 'Distribuir atividades prioritárias entre segunda e sexta-feira.',
      status: TaskStatus.TODO,
      dueDate: addDaysISO(today, 1),
      priority: TaskPriority.MEDIUM,
      comments: [],
      createdAt: nowISO,
      updatedAt: nowISO,
    },
    {
      id: 'task-seed-6',
      title: 'Organizar documentos e comprovantes',
      description: 'Separar arquivos por categoria na pasta de backup.',
      status: TaskStatus.IN_PROGRESS,
      dueDate: addDaysISO(today, 2),
      priority: TaskPriority.LOW,
      comments: [],
      createdAt: nowISO,
      updatedAt: nowISO,
    },
    {
      id: 'task-seed-7',
      title: 'Agendar manutenção preventiva',
      description: 'Confirmar disponibilidade de horário no período da manhã.',
      status: TaskStatus.TODO,
      dueDate: addDaysISO(today, 3),
      priority: TaskPriority.MEDIUM,
      comments: [],
      createdAt: nowISO,
      updatedAt: nowISO,
    },
  ];
}
