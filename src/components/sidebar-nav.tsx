import { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CalendarCheck2,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  LogOut,
  Moon,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sun,
  Video,
  X,
} from 'lucide-react';
import { Appointment } from '@/src/types/agenda';
import { DayFilterValue, Task, TaskStatus, ViewMode } from '@/src/types/task';
import { ThemeMode } from '@/src/hooks/use-theme';
import {
  formatMonthYear,
  getMonthCalendarGrid,
  getTodayISO,
  parseISODate,
} from '@/src/utils/date-utils';

export interface SidebarNavProps {
  /** Usuário autenticado na sessão atual */
  user: User;
  /** Indica se o usuário atual possui permissão de administrador */
  isAdmin: boolean;
  /** Quantidade de solicitações de acesso pendentes (somente para admins) */
  pendingAccessCount: number;
  /** Lista completa de tarefas para contadores e marcações no mini calendário */
  tasks: Task[];
  /** Lista de compromissos/reuniões agendados para contador e marcações no calendário */
  appointments: Appointment[];
  /** Visualização ativa */
  viewMode: ViewMode;
  /** Filtro de dia ativo */
  selectedDayFilter: DayFilterValue;
  /** Tema atual (claro/escuro) */
  theme: ThemeMode;
  /** Controla exibição do menu lateral em telas móveis */
  isMobileOpen: boolean;
  /** Callback para fechar o menu em telas móveis */
  onCloseMobile: () => void;
  /** Callback ao selecionar uma visualização no menu */
  onSelectView: (mode: ViewMode) => void;
  /** Callback ao escolher uma data diretamente no mini calendário */
  onPickCalendarDate: (isoDate: string) => void;
  /** Callback para alternar tema claro/escuro */
  onToggleTheme: () => void;
  /** Callback para exportar backup JSON */
  onExportJSON: () => void;
  /** Callback para adicionar atividades de exemplo */
  onResetDemo: () => void;
  /** Callback para abrir o painel de conta e permissões */
  onOpenPermissions: () => void;
  /** Callback para encerrar sessão */
  onSignOut: () => void;
}

const MINI_WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

/**
 * Barra lateral fixa (desktop) e gaveta deslizante (mobile) contendo navegação,
 * mini calendário interativo, resumo numérico e preferências.
 */
export function SidebarNav({
  user,
  isAdmin,
  pendingAccessCount,
  tasks,
  appointments,
  viewMode,
  selectedDayFilter,
  theme,
  isMobileOpen,
  onCloseMobile,
  onSelectView,
  onPickCalendarDate,
  onToggleTheme,
  onExportJSON,
  onResetDemo,
  onOpenPermissions,
  onSignOut,
}: SidebarNavProps) {
  const userName = user.displayName || user.email?.split('@')[0] || 'Usuário';
  const userInitial = userName.charAt(0).toUpperCase();
  const todayISO = getTodayISO();
  const initialDate = parseISODate(todayISO);
  const [calendarYear, setCalendarYear] = useState(initialDate.getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(initialDate.getMonth());

  // Métricas reais calculadas das tarefas do usuário
  const summary = useMemo(() => {
    let todo = 0;
    let inProgress = 0;
    let done = 0;
    let overdue = 0;
    let todayTotal = 0;
    let upcomingMeetings = 0;
    const datesWithActivity = new Set<string>();

    for (const t of tasks) {
      datesWithActivity.add(t.dueDate);
      if (t.status === TaskStatus.TODO) todo += 1;
      else if (t.status === TaskStatus.IN_PROGRESS) inProgress += 1;
      else if (t.status === TaskStatus.DONE) done += 1;

      if (t.status !== TaskStatus.DONE && t.dueDate < todayISO) overdue += 1;
      if (t.dueDate === todayISO) todayTotal += 1;
    }

    for (const appt of appointments) {
      datesWithActivity.add(appt.date);
      if (appt.date >= todayISO) upcomingMeetings += 1;
    }

    return {
      todo,
      inProgress,
      done,
      overdue,
      todayTotal,
      upcomingMeetings,
      datesWithTasks: datesWithActivity,
    };
  }, [tasks, appointments, todayISO]);

  const calendarCells = useMemo(
    () => getMonthCalendarGrid(calendarYear, calendarMonth),
    [calendarYear, calendarMonth]
  );

  const handleShiftMonth = (delta: number) => {
    const next = new Date(calendarYear, calendarMonth + delta, 1, 12, 0, 0);
    setCalendarYear(next.getFullYear());
    setCalendarMonth(next.getMonth());
  };

  const navItems: {
    id: ViewMode;
    label: string;
    Icon: typeof Columns3;
    count: number;
    highlightCount?: boolean;
  }[] = [
    {
      id: ViewMode.KANBAN_STATUS,
      label: 'Quadro Kanban',
      Icon: Columns3,
      count: tasks.length,
    },
    {
      id: ViewMode.KANBAN_DAYS,
      label: 'Quadro por Dias',
      Icon: CalendarDays,
      count: summary.todo + summary.inProgress,
    },
    {
      id: ViewMode.TODAY,
      label: 'Agenda de Hoje',
      Icon: CalendarCheck2,
      count: summary.todayTotal,
    },
    {
      id: ViewMode.AGENDA,
      label: 'Reuniões e Calls',
      Icon: Video,
      count: summary.upcomingMeetings,
    },
    {
      id: ViewMode.COMPLETED,
      label: 'Concluídas',
      Icon: CheckSquare,
      count: summary.done,
    },
    ...(isAdmin
      ? [
          {
            id: ViewMode.ADMIN_USERS,
            label: 'Gestão de Acessos',
            Icon: Shield,
            count: pendingAccessCount,
            highlightCount: pendingAccessCount > 0,
          },
        ]
      : []),
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[var(--bg-surface)] border-r border-[var(--border-hairline)]">
      {/* Cabeçalho da marca */}
      <div className="flex items-center justify-between h-14 px-5 border-b border-[var(--border-hairline)] shrink-0">
        <span className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
          DiaKanban
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fechar menu lateral"
          className="lg:hidden p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Corpo rolável da sidebar */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
        {/* Navegação principal */}
        <nav aria-label="Visualizações principais" className="space-y-1">
          {navItems.map(({ id, label, Icon, count, highlightCount }) => {
            const isActive = viewMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onSelectView(id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </span>
                <span
                  className={`font-mono-tabular text-xs shrink-0 ${
                    highlightCount && !isActive
                      ? 'font-semibold text-amber-600 dark:text-amber-400'
                      : 'opacity-80'
                  }`}
                >
                  {String(count).padStart(2, '0')}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Mini Calendário Interativo */}
        <div className="pt-5 border-t border-[var(--border-hairline)]">
          <div className="flex items-center justify-between mb-3 px-1">
            <h2 className="font-display text-xs font-semibold text-[var(--text-primary)]">
              {formatMonthYear(calendarYear, calendarMonth)}
            </h2>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => handleShiftMonth(-1)}
                aria-label="Mês anterior"
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleShiftMonth(1)}
                aria-label="Próximo mês"
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center mb-1">
            {MINI_WEEKDAYS.map((dayLetter, i) => (
              <span key={i} className="text-[11px] font-medium text-[var(--text-muted)]">
                {dayLetter}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center">
            {calendarCells.map((cell) => {
              const hasTask = summary.datesWithTasks.has(cell.iso);
              const isSelected = selectedDayFilter === cell.iso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    onPickCalendarDate(cell.iso);
                    onCloseMobile();
                  }}
                  aria-label={`Ver tarefas de ${cell.iso}`}
                  className={`relative mx-auto flex flex-col items-center justify-center w-8 h-8 rounded-md font-mono-tabular text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    isSelected
                      ? 'bg-[var(--accent-primary)] text-white font-semibold'
                      : cell.isToday
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold'
                      : cell.inCurrentMonth
                      ? 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                      : 'text-[var(--text-muted)] opacity-45 hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <span>{cell.dayNumber}</span>
                  {hasTask && (
                    <span
                      aria-hidden="true"
                      className={`w-3 h-[2px] rounded-full mt-0.5 ${
                        isSelected ? 'bg-blue-200' : 'bg-[var(--accent-primary)]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Resumo numérico limpo (sem cartões aninhados) */}
        <div className="pt-5 border-t border-[var(--border-hairline)] space-y-2 px-1">
          <h2 className="font-display text-xs font-semibold text-[var(--text-primary)] mb-2.5">
            Resumo das atividades
          </h2>
          <div className="flex items-center justify-between text-xs py-1">
            <span className="text-[var(--text-secondary)]">A Fazer</span>
            <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
              {String(summary.todo).padStart(2, '0')}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs py-1 border-t border-[var(--border-hairline)]">
            <span className="text-amber-700 dark:text-amber-400">Em Andamento</span>
            <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
              {String(summary.inProgress).padStart(2, '0')}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs py-1 border-t border-[var(--border-hairline)]">
            <span className="text-emerald-700 dark:text-emerald-400">Concluídas</span>
            <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
              {String(summary.done).padStart(2, '0')}
            </span>
          </div>
          {summary.overdue > 0 && (
            <div className="flex items-center justify-between text-xs py-1 border-t border-[var(--border-hairline)]">
              <span className="text-red-600 dark:text-red-400 font-medium">Atrasadas</span>
              <span className="font-mono-tabular font-semibold text-red-600 dark:text-red-400">
                {String(summary.overdue).padStart(2, '0')}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Rodapé com perfil do usuário autenticado, permissões e utilitários */}
      <div className="p-3.5 border-t border-[var(--border-hairline)] space-y-2 shrink-0">
        {/* Cartão compacto da conta conectada */}
        <div className="flex items-center justify-between gap-2 px-2 py-2 rounded-lg bg-[var(--bg-subtle)]/70">
          <button
            type="button"
            onClick={() => {
              onOpenPermissions();
              onCloseMobile();
            }}
            title="Ver conta e permissões"
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={userName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[var(--border-hairline)] shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[var(--accent-primary)] text-white font-display font-semibold text-xs flex items-center justify-center shrink-0">
                {userInitial}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {userName}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                {isAdmin ? 'Administrador' : user.email}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sair da conta"
            title="Sair da conta"
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => {
              onOpenPermissions();
              onCloseMobile();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Permissões e conta
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors whitespace-nowrap"
          >
            {theme === 'light' ? (
              <>
                <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Modo escuro
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Modo claro
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onExportJSON}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Exportar backup
          </button>

          <button
            type="button"
            onClick={onResetDemo}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Carregar exemplos
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Sidebar fixa em desktop */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Gaveta mobile com fundo escurecido */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
