import { CalendarDays, ChevronLeft, ChevronRight, Columns3 } from 'lucide-react';
import { DayFilterValue, Task, TaskStatus, ViewMode } from '@/src/types/task';
import { WeekDayItem, formatWeekRange, getTodayISO } from '@/src/utils/date-utils';

export interface DayStripProps {
  /** Lista completa de tarefas para contabilizar os indicadores de cada dia */
  allTasks: Task[];
  /** Os 7 dias da semana atualmente exibida */
  weekDays: WeekDayItem[];
  /** Data de referência da semana atual */
  weekReferenceISO: string;
  /** Filtro de dia selecionado na visão Kanban por Status */
  selectedDayFilter: DayFilterValue;
  /** Modo de visualização atual */
  viewMode: ViewMode;
  /** Filtro de status opcional usado na visão por Dias */
  statusFilter: TaskStatus | 'all';
  /** Callback ao selecionar um dia ou 'all' / 'overdue' */
  onSelectDayFilter: (filter: DayFilterValue) => void;
  /** Callback para avançar ou retroceder semanas */
  onChangeWeek: (deltaWeeks: number) => void;
  /** Callback para retornar à semana atual */
  onJumpToToday: () => void;
  /** Callback para alternar entre Quadro por Status e Quadro por Dias */
  onChangeViewMode: (mode: ViewMode) => void;
  /** Callback ao alterar o filtro de status na visão por Dias */
  onChangeStatusFilter: (status: TaskStatus | 'all') => void;
}

/**
 * Barra contextual de dias da semana e controle de visualização.
 * Exibe a faixa de dias com contagem de atividades e permite filtrar ou navegar entre semanas.
 */
export function DayStrip({
  allTasks,
  weekDays,
  weekReferenceISO,
  selectedDayFilter,
  viewMode,
  statusFilter,
  onSelectDayFilter,
  onChangeWeek,
  onJumpToToday,
  onChangeViewMode,
  onChangeStatusFilter,
}: DayStripProps) {
  const todayISO = getTodayISO();

  // Contagem de tarefas por data e atrasadas
  const countByDate = new Map<string, number>();
  let overdueCount = 0;

  for (const task of allTasks) {
    countByDate.set(task.dueDate, (countByDate.get(task.dueDate) ?? 0) + 1);
    if (task.status !== TaskStatus.DONE && task.dueDate < todayISO) {
      overdueCount += 1;
    }
  }

  const showDaySelectorStrip = viewMode === ViewMode.KANBAN_STATUS;
  const showWeekNavigation =
    viewMode === ViewMode.KANBAN_STATUS || viewMode === ViewMode.KANBAN_DAYS;

  return (
    <div className="space-y-3">
      {/* Linha superior: Navegação semanal + alternador de modo Kanban */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {showWeekNavigation ? (
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              <button
                type="button"
                onClick={() => onChangeWeek(-1)}
                aria-label="Semana anterior"
                title="Semana anterior"
                className="p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-l-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onJumpToToday}
                className="px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] border-x border-[var(--border-hairline)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={() => onChangeWeek(1)}
                aria-label="Próxima semana"
                title="Próxima semana"
                className="p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-r-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <span className="font-mono-tabular text-xs sm:text-sm font-medium text-[var(--text-secondary)] whitespace-nowrap">
              {formatWeekRange(weekReferenceISO)}
            </span>
          </div>
        ) : (
          <div />
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Filtro de status na visão por Dias */}
          {viewMode === ViewMode.KANBAN_DAYS && (
            <div
              role="group"
              aria-label="Filtrar por status"
              className="inline-flex items-center p-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)]"
            >
              {(
                [
                  { value: 'all', label: 'Todos' },
                  { value: TaskStatus.TODO, label: 'A Fazer' },
                  { value: TaskStatus.IN_PROGRESS, label: 'Em Andamento' },
                  { value: TaskStatus.DONE, label: 'Concluído' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeStatusFilter(opt.value)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    statusFilter === opt.value
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* Alternador rápido entre Kanban por Status e Kanban por Dias */}
          {(viewMode === ViewMode.KANBAN_STATUS || viewMode === ViewMode.KANBAN_DAYS) && (
            <div
              role="tablist"
              aria-label="Modo de visualização do quadro"
              className="inline-flex items-center p-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === ViewMode.KANBAN_STATUS}
                onClick={() => onChangeViewMode(ViewMode.KANBAN_STATUS)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  viewMode === ViewMode.KANBAN_STATUS
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Columns3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Por Status
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === ViewMode.KANBAN_DAYS}
                onClick={() => onChangeViewMode(ViewMode.KANBAN_DAYS)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  viewMode === ViewMode.KANBAN_DAYS
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Por Dias
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Faixa horizontal interativa de dias (na visão Kanban por Status) */}
      {showDaySelectorStrip && (
        <div
          role="group"
          aria-label="Filtrar atividades por dia"
          className="flex items-stretch gap-2 overflow-x-auto pb-1"
        >
          {/* Botão: Todos os dias */}
          <button
            type="button"
            onClick={() => onSelectDayFilter('all')}
            className={`flex flex-col justify-center px-3.5 py-2 rounded-lg border text-left transition-colors whitespace-nowrap shrink-0 min-w-[92px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              selectedDayFilter === 'all'
                ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="text-xs font-medium">Todos os dias</span>
            <span
              className={`font-mono-tabular text-xs mt-0.5 ${
                selectedDayFilter === 'all' ? 'text-blue-100' : 'text-[var(--text-muted)]'
              }`}
            >
              {String(allTasks.length).padStart(2, '0')} tarefas
            </span>
          </button>

          {/* Botão: Atrasadas (só exibe quando houver pendências vencidas) */}
          {overdueCount > 0 && (
            <button
              type="button"
              onClick={() => onSelectDayFilter('overdue')}
              className={`flex flex-col justify-center px-3.5 py-2 rounded-lg border text-left transition-colors whitespace-nowrap shrink-0 min-w-[92px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
                selectedDayFilter === 'overdue'
                  ? 'bg-red-600 border-red-600 text-white'
                  : 'bg-[var(--bg-surface)] border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30'
              }`}
            >
              <span className="text-xs font-medium">Atrasadas</span>
              <span
                className={`font-mono-tabular text-xs mt-0.5 ${
                  selectedDayFilter === 'overdue'
                    ? 'text-red-100'
                    : 'text-red-600/80 dark:text-red-400/80'
                }`}
              >
                {String(overdueCount).padStart(2, '0')} pendentes
              </span>
            </button>
          )}

          {/* Os 7 dias da semana selecionada */}
          {weekDays.map((day) => {
            const count = countByDate.get(day.iso) ?? 0;
            const isSelected = selectedDayFilter === day.iso;

            return (
              <button
                key={day.iso}
                type="button"
                onClick={() => onSelectDayFilter(day.iso)}
                className={`flex flex-col justify-center flex-1 min-w-[84px] px-3 py-2 rounded-lg border text-left transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isSelected
                    ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                    : day.isToday
                    ? 'bg-[var(--accent-soft)] border-blue-300 dark:border-blue-800 text-blue-900 dark:text-blue-200 hover:border-blue-400'
                    : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-medium ${
                      isSelected
                        ? 'text-blue-100'
                        : day.isToday
                        ? 'text-blue-700 dark:text-blue-300'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {day.isToday ? 'Hoje' : day.weekdayShort}
                  </span>
                  <span
                    className={`font-mono-tabular text-xs font-semibold ${
                      isSelected ? 'text-white' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {day.dayNumber}
                  </span>
                </div>
                <span
                  className={`font-mono-tabular text-[11px] mt-0.5 ${
                    isSelected ? 'text-blue-100' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {count === 0 ? 'Livre' : count === 1 ? '01 tarefa' : `${String(count).padStart(2, '0')} tarefas`}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
