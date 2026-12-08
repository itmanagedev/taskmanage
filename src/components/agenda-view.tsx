import { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import { GoogleSignInButton } from '@/src/components/google-signin-button';
import { Appointment, AppointmentSource } from '@/src/types/agenda';
import {
  WeekDayItem,
  formatFullDayTitle,
  formatWeekRange,
  getTodayISO,
} from '@/src/utils/date-utils';

export interface AgendaViewProps {
  /** Lista completa de compromissos (locais + Google Calendar) */
  appointments: Appointment[];
  /** Os 7 dias da semana atualmente exibida */
  weekDays: WeekDayItem[];
  /** Data de referência da semana */
  weekReferenceISO: string;
  /** Usuário Google autenticado, quando conectado */
  googleUser: User | null;
  /** Indica se a sessão Google Workspace está ativa */
  isGoogleConnected: boolean;
  /** Indica login em andamento */
  isAuthenticating: boolean;
  /** Indica sincronização ativa com o Google Calendar */
  isSyncingCalendar: boolean;
  /** Indica ação de API em execução */
  isBusyAction: boolean;
  /** Callback para conectar conta Google */
  onConnectGoogle: () => void;
  /** Callback para desconectar conta Google */
  onDisconnectGoogle: () => void;
  /** Callback para sincronizar compromissos da semana atual */
  onSyncCalendar: () => void;
  /** Callback para mudar a semana (-1 / +1) */
  onChangeWeek: (deltaWeeks: number) => void;
  /** Callback para voltar para hoje */
  onJumpToToday: () => void;
  /** Callback para abrir o modal de novo compromisso */
  onNewAppointment: (dateISO?: string) => void;
  /** Callback para editar um compromisso */
  onEditAppointment: (appointment: Appointment) => void;
  /** Callback para solicitar exclusão de um compromisso */
  onRequestDeleteAppointment: (appointment: Appointment) => void;
  /** Callback para abrir o modal de envio do link do Google Meet por e-mail */
  onOpenSendMeetModal: (appointment: Appointment) => void;
  /** Callback para gerar uma sala instantânea do Google Meet */
  onGenerateQuickMeet: () => Promise<string>;
  /** Callback para enviar um link instantâneo avulso por e-mail */
  onOpenSendStandaloneMeet: (meetLink: string) => void;
}

/**
 * Painel de controle de agenda de compromissos, reuniões e calls
 * com integração real ao Google Calendar, Google Meet e Gmail.
 */
export function AgendaView({
  appointments,
  weekDays,
  weekReferenceISO,
  googleUser,
  isGoogleConnected,
  isAuthenticating,
  isSyncingCalendar,
  isBusyAction,
  onConnectGoogle,
  onDisconnectGoogle,
  onSyncCalendar,
  onChangeWeek,
  onJumpToToday,
  onNewAppointment,
  onEditAppointment,
  onRequestDeleteAppointment,
  onOpenSendMeetModal,
  onGenerateQuickMeet,
  onOpenSendStandaloneMeet,
}: AgendaViewProps) {
  const todayISO = getTodayISO();
  const [selectedDay, setSelectedDay] = useState<'week' | string>('week');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [quickMeetLink, setQuickMeetLink] = useState<string>('');
  const [isCreatingQuickMeet, setIsCreatingQuickMeet] = useState<boolean>(false);

  const weekISOSet = useMemo(() => new Set(weekDays.map((d) => d.iso)), [weekDays]);

  const countByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const appt of appointments) {
      map.set(appt.date, (map.get(appt.date) ?? 0) + 1);
    }
    return map;
  }, [appointments]);

  const weekAppointments = useMemo(
    () => appointments.filter((a) => weekISOSet.has(a.date)),
    [appointments, weekISOSet]
  );

  const filteredAppointments = useMemo(() => {
    if (selectedDay === 'week') return weekAppointments;
    return appointments.filter((a) => a.date === selectedDay);
  }, [appointments, weekAppointments, selectedDay]);

  // Agrupa compromissos por data para exibição cronológica limpa
  const groupedDays = useMemo(() => {
    const groups = new Map<string, Appointment[]>();
    for (const appt of filteredAppointments) {
      const list = groups.get(appt.date) ?? [];
      list.push(appt);
      groups.set(appt.date, list);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredAppointments]);

  const handleCopyLink = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 2000);
    } catch {
      // Ignora erro de clipboard
    }
  };

  const handleQuickMeet = async () => {
    setIsCreatingQuickMeet(true);
    try {
      const uri = await onGenerateQuickMeet();
      setQuickMeetLink(uri);
    } catch {
      // Erro já exibido pela faixa de alerta
    } finally {
      setIsCreatingQuickMeet(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Barra de conexão com Google Calendar, Google Meet e Gmail */}
      <section
        aria-label="Integração com Google Workspace"
        className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 sm:p-5"
      >
        {isGoogleConnected ? (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Google Calendar, Meet e Gmail conectados
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                {googleUser?.displayName ? `${googleUser.displayName} · ` : ''}
                {googleUser?.email ?? 'Conta Google ativa'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isCreatingQuickMeet || isBusyAction}
                onClick={handleQuickMeet}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {isCreatingQuickMeet ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Video className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Gerar sala Meet rápida</span>
              </button>

              <button
                type="button"
                disabled={isSyncingCalendar}
                onClick={onSyncCalendar}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncingCalendar ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isSyncingCalendar ? 'Sincronizando...' : 'Sincronizar'}</span>
              </button>

              <button
                type="button"
                onClick={onDisconnectGoogle}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--text-muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pausar sessão</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Conecte sua conta Google para reuniões e Google Meet
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                Sincronize seus compromissos do Google Calendar, gere links de videochamada do Google Meet em um clique e envie o convite por e-mail diretamente pela ferramenta.
              </p>
            </div>
            <div className="shrink-0">
              <GoogleSignInButton
                onClick={onConnectGoogle}
                isLoading={isAuthenticating}
              />
            </div>
          </div>
        )}

        {/* Faixa exibida quando o usuário gera uma sala instantânea do Google Meet */}
        {quickMeetLink && (
          <div className="mt-4 pt-4 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Sala do Google Meet pronta para compartilhar
              </p>
              <a
                href={quickMeetLink}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono-tabular text-xs sm:text-sm text-[var(--accent-primary)] hover:underline break-all"
              >
                {quickMeetLink}
              </a>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyLink('quick-meet', quickMeetLink)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--border-strong)] whitespace-nowrap shrink-0"
              >
                {copiedId === 'quick-meet' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copiar link</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenSendStandaloneMeet(quickMeetLink)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)] hover:bg-blue-100 dark:hover:bg-blue-950/60 whitespace-nowrap shrink-0"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Enviar por e-mail</span>
              </button>
              <a
                href={quickMeetLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Abrir Meet</span>
              </a>
            </div>
          </div>
        )}
      </section>

      {/* Navegação semanal e seletor de dias da agenda */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              <button
                type="button"
                onClick={() => {
                  setSelectedDay('week');
                  onChangeWeek(-1);
                }}
                aria-label="Semana anterior"
                className="p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-l-lg transition-colors"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedDay('week');
                  onJumpToToday();
                }}
                className="px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] border-x border-[var(--border-hairline)] transition-colors whitespace-nowrap shrink-0"
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedDay('week');
                  onChangeWeek(1);
                }}
                aria-label="Próxima semana"
                className="p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-r-lg transition-colors"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <span className="font-mono-tabular text-xs sm:text-sm font-medium text-[var(--text-secondary)] whitespace-nowrap">
              {formatWeekRange(weekReferenceISO)}
            </span>
          </div>

          <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
            {String(filteredAppointments.length).padStart(2, '0')}{' '}
            {filteredAppointments.length === 1 ? 'compromisso' : 'compromissos'}
          </span>
        </div>

        {/* Faixa de dias da semana */}
        <div
          role="group"
          aria-label="Filtrar compromissos por dia"
          className="flex items-stretch gap-2 overflow-x-auto pb-1"
        >
          <button
            type="button"
            onClick={() => setSelectedDay('week')}
            className={`flex flex-col justify-center px-3.5 py-2 rounded-lg border text-left transition-colors whitespace-nowrap shrink-0 min-w-[100px] ${
              selectedDay === 'week'
                ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="text-xs font-medium">Toda a semana</span>
            <span
              className={`font-mono-tabular text-[11px] mt-0.5 ${
                selectedDay === 'week' ? 'text-blue-100' : 'text-[var(--text-muted)]'
              }`}
            >
              {String(weekAppointments.length).padStart(2, '0')} reuniões
            </span>
          </button>

          {weekDays.map((day) => {
            const count = countByDate.get(day.iso) ?? 0;
            const isSelected = selectedDay === day.iso;

            return (
              <button
                key={day.iso}
                type="button"
                onClick={() => setSelectedDay(day.iso)}
                className={`flex flex-col justify-center flex-1 min-w-[84px] px-3 py-2 rounded-lg border text-left transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                    : day.isToday
                    ? 'bg-[var(--accent-soft)] border-blue-300 dark:border-blue-800 text-blue-900 dark:text-blue-200'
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
                  {count === 0
                    ? 'Livre'
                    : count === 1
                    ? '01 call'
                    : `${String(count).padStart(2, '0')} calls`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Lista cronológica de compromissos agrupados por dia */}
      {isSyncingCalendar && groupedDays.length === 0 ? (
        <div
          className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 space-y-4"
          role="status"
          aria-label="Carregando compromissos"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex items-center gap-4 py-3 border-b last:border-b-0 border-[var(--border-hairline)]"
            >
              <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/5 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                <div className="h-3 w-3/5 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : groupedDays.length === 0 ? (
        <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-12 text-center">
          <Calendar
            className="w-8 h-8 text-[var(--text-muted)] mx-auto mb-3 opacity-60"
            aria-hidden="true"
          />
          <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Nenhum compromisso agendado neste período
          </h3>
          <p className="text-sm text-[var(--text-muted)] mt-1 max-w-md mx-auto">
            Agende suas reuniões e calls com horário definido, gere o link do Google Meet e compartilhe com os participantes.
          </p>
          <button
            type="button"
            onClick={() =>
              onNewAppointment(selectedDay === 'week' ? todayISO : selectedDay)
            }
            className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Agendar reunião</span>
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedDays.map(([dateISO, dayAppointments]) => {
            const isToday = dateISO === todayISO;

            return (
              <section
                key={dateISO}
                className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-hidden"
              >
                <div className="flex items-center justify-between gap-3 px-5 py-3 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3
                      className={`font-display text-sm font-semibold truncate ${
                        isToday
                          ? 'text-[var(--accent-primary)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatFullDayTitle(dateISO)}
                    </h3>
                    {isToday && (
                      <span className="text-xs font-medium text-[var(--accent-primary)] whitespace-nowrap shrink-0">
                        · Hoje
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onNewAppointment(dateISO)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Agendar neste dia</span>
                  </button>
                </div>

                <ul className="divide-y divide-[var(--border-hairline)]">
                  {dayAppointments.map((appt) => {
                    const isGoogle = appt.source === AppointmentSource.GOOGLE_CALENDAR;

                    return (
                      <li
                        key={appt.id}
                        className="p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[var(--bg-subtle)]/40 transition-colors"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-5 min-w-0 flex-1">
                          {/* Horário tabular */}
                          <div className="flex items-center gap-1.5 font-mono-tabular text-xs sm:text-sm font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 sm:w-32 pt-0.5">
                            <Clock
                              className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              {appt.startTime} – {appt.endTime}
                            </span>
                          </div>

                          {/* Título, pauta e metadados sem pílulas */}
                          <div className="min-w-0 flex-1 space-y-1">
                            <button
                              type="button"
                              onClick={() => onEditAppointment(appt)}
                              className="text-left font-medium text-sm text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors block max-w-full truncate"
                            >
                              {appt.title}
                            </button>

                            {appt.description && (
                              <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed">
                                {appt.description}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)] pt-0.5">
                              <span
                                className={
                                  isGoogle
                                    ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                    : 'text-[var(--text-secondary)]'
                                }
                              >
                                {isGoogle ? 'Google Calendar' : 'Agenda Privada'}
                              </span>

                              {appt.attendees.length > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                                    <Users className="w-3 h-3" aria-hidden="true" />
                                    {appt.attendees.length}{' '}
                                    {appt.attendees.length === 1
                                      ? 'participante'
                                      : 'participantes'}
                                  </span>
                                </>
                              )}

                              {appt.meetLink && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 text-[var(--accent-primary)] font-medium whitespace-nowrap">
                                    <Video className="w-3 h-3" aria-hidden="true" />
                                    Google Meet pronto
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Ações da reunião: Meet, Enviar link, Editar e Excluir */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {appt.meetLink ? (
                            <>
                              <a
                                href={appt.meetLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] rounded-lg transition-colors whitespace-nowrap shrink-0"
                              >
                                <Video className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Entrar no Meet</span>
                              </a>

                              <button
                                type="button"
                                onClick={() => handleCopyLink(appt.id, appt.meetLink)}
                                title="Copiar link do Google Meet"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0"
                              >
                                {copiedId === appt.id ? (
                                  <>
                                    <Check
                                      className="w-3.5 h-3.5 text-emerald-600"
                                      aria-hidden="true"
                                    />
                                    <span>Copiado</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Copiar</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => onOpenSendMeetModal(appt)}
                                title="Enviar link do Google Meet por e-mail"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)] hover:bg-blue-100 dark:hover:bg-blue-950/60 transition-colors whitespace-nowrap shrink-0"
                              >
                                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Enviar link</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onEditAppointment(appt)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:border-[var(--accent-primary)] transition-colors whitespace-nowrap shrink-0"
                            >
                              <Video className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Adicionar Meet</span>
                            </button>
                          )}

                          <div className="flex items-center gap-0.5 pl-1 border-l border-[var(--border-hairline)]">
                            <button
                              type="button"
                              onClick={() => onEditAppointment(appt)}
                              aria-label={`Editar compromisso ${appt.title}`}
                              title="Editar compromisso"
                              className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDeleteAppointment(appt)}
                              aria-label={`Excluir compromisso ${appt.title}`}
                              title="Excluir compromisso"
                              className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/30 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
