import { FormEvent, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Loader2,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  Appointment,
  AppointmentFormValues,
  AppointmentSource,
} from '@/src/types/agenda';
import { addDaysISO, getTodayISO } from '@/src/utils/date-utils';

export interface MeetingModalProps {
  /** Controla exibição do modal */
  isOpen: boolean;
  /** Compromisso em edição ou null para novo agendamento */
  editingAppointment: Appointment | null;
  /** Data sugerida inicialmente */
  initialDate: string;
  /** Indica se a conta Google Workspace está conectada */
  isGoogleConnected: boolean;
  /** Indica se há operação em andamento */
  isBusy: boolean;
  /** Callback para fechar o modal */
  onClose: () => void;
  /** Callback para solicitar confirmação/salvamento do compromisso */
  onRequestSave: (values: AppointmentFormValues, existing?: Appointment | null) => void;
  /** Callback para solicitar exclusão do compromisso em edição */
  onRequestDelete?: (appointment: Appointment) => void;
  /** Callback para gerar uma sala real no Google Meet pela API */
  onGenerateMeetLink: () => Promise<string>;
  /** Callback para conectar conta Google diretamente do modal */
  onConnectGoogle: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Extrai e valida lista de e-mails separados por vírgula, ponto-e-vírgula ou espaço */
function parseEmailList(raw: string): { valid: string[]; invalid: string[] } {
  const parts = raw
    .split(/[,;\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);

  const valid: string[] = [];
  const invalid: string[] = [];
  for (const item of parts) {
    if (EMAIL_REGEX.test(item)) {
      if (!valid.includes(item)) valid.push(item);
    } else {
      invalid.push(item);
    }
  }
  return { valid, invalid };
}

/**
 * Modal completo para agendar ou editar compromissos, reuniões e calls
 * com geração integrada de link do Google Meet e sincronização no Google Calendar.
 */
export function MeetingModal({
  isOpen,
  editingAppointment,
  initialDate,
  isGoogleConnected,
  isBusy,
  onClose,
  onRequestSave,
  onRequestDelete,
  onGenerateMeetLink,
  onConnectGoogle,
}: MeetingModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [attendeesRaw, setAttendeesRaw] = useState('');
  const [meetLink, setMeetLink] = useState('');
  const [syncToGoogleCalendar, setSyncToGoogleCalendar] = useState(true);
  const [generateGoogleMeet, setGenerateGoogleMeet] = useState(true);
  const [isGeneratingMeet, setIsGeneratingMeet] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingAppointment) {
      setTitle(editingAppointment.title);
      setDescription(editingAppointment.description);
      setDate(editingAppointment.date);
      setStartTime(editingAppointment.startTime);
      setEndTime(editingAppointment.endTime);
      setAttendeesRaw(editingAppointment.attendees.join(', '));
      setMeetLink(editingAppointment.meetLink);
      setSyncToGoogleCalendar(
        editingAppointment.source === AppointmentSource.GOOGLE_CALENDAR
      );
      setGenerateGoogleMeet(Boolean(editingAppointment.meetLink));
    } else {
      setTitle('');
      setDescription('');
      setDate(initialDate || getTodayISO());
      setStartTime('09:00');
      setEndTime('10:00');
      setAttendeesRaw('');
      setMeetLink('');
      setSyncToGoogleCalendar(isGoogleConnected);
      setGenerateGoogleMeet(isGoogleConnected);
    }
    setCopiedLink(false);
    setValidationError(null);
  }, [isOpen, editingAppointment, initialDate, isGoogleConnected]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy && !isGeneratingMeet) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isBusy, isGeneratingMeet, onClose]);

  if (!isOpen) return null;

  const todayISO = getTodayISO();
  const tomorrowISO = addDaysISO(todayISO, 1);

  const handleGenerateMeetClick = async () => {
    setValidationError(null);
    setIsGeneratingMeet(true);
    try {
      const uri = await onGenerateMeetLink();
      setMeetLink(uri);
      setGenerateGoogleMeet(true);
    } catch {
      // Erro já tratado pelo hook useAgenda
    } finally {
      setIsGeneratingMeet(false);
    }
  };

  const handleCopyMeetLink = async () => {
    if (!meetLink.trim()) return;
    try {
      await navigator.clipboard.writeText(meetLink.trim());
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignora erro de permissão de clipboard
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setValidationError('Informe o título da reunião ou compromisso.');
      return;
    }
    if (!date) {
      setValidationError('Selecione a data do compromisso.');
      return;
    }
    if (!startTime || !endTime) {
      setValidationError('Informe os horários de início e término.');
      return;
    }
    if (endTime <= startTime) {
      setValidationError('O horário de término deve ser posterior ao início.');
      return;
    }

    const { valid, invalid } = parseEmailList(attendeesRaw);
    if (invalid.length > 0) {
      setValidationError(`E-mail inválido encontrado: ${invalid.join(', ')}`);
      return;
    }

    onRequestSave(
      {
        title: title.trim(),
        description: description.trim(),
        date,
        startTime,
        endTime,
        attendees: valid,
        meetLink: meetLink.trim(),
        syncToGoogleCalendar: isGoogleConnected && syncToGoogleCalendar,
        generateGoogleMeet: isGoogleConnected && generateGoogleMeet,
      },
      editingAppointment
    );
  };

  const isEditingGoogleEvent =
    editingAppointment?.source === AppointmentSource.GOOGLE_CALENDAR;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meeting-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
        onClick={() => {
          if (!isBusy && !isGeneratingMeet) onClose();
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg max-h-[92vh] flex flex-col rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)] shrink-0">
          <h2
            id="meeting-modal-title"
            className="font-display text-base font-semibold text-[var(--text-primary)]"
          >
            {editingAppointment ? 'Editar compromisso' : 'Agendar reunião ou call'}
          </h2>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-6 space-y-4">
          {validationError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-400"
            >
              {validationError}
            </div>
          )}

          {/* Título */}
          <div className="space-y-1.5">
            <label
              htmlFor="meeting-title-input"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Título da reunião ou call
            </label>
            <input
              id="meeting-title-input"
              type="text"
              autoFocus
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="Ex.: Call de alinhamento de projeto"
              className="w-full h-10 px-3.5 text-sm rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] transition-colors"
            />
          </div>

          {/* Data e horários */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="meeting-date-input"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Data
              </label>
              <input
                id="meeting-date-input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="meeting-start-input"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Início
              </label>
              <input
                id="meeting-start-input"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="meeting-end-input"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Término
              </label>
              <input
                id="meeting-end-input"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
          </div>

          {/* Atalhos de data */}
          <div className="flex items-center gap-2 -mt-1">
            <span className="text-xs text-[var(--text-muted)]">Data rápida:</span>
            {[
              { label: 'Hoje', iso: todayISO },
              { label: 'Amanhã', iso: tomorrowISO },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setDate(item.iso)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  date === item.iso
                    ? 'bg-[var(--accent-soft)] border-blue-400 dark:border-blue-700 text-[var(--accent-primary)]'
                    : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Participantes */}
          <div className="space-y-1.5">
            <label
              htmlFor="meeting-attendees-input"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Participantes (e-mails separados por vírgula)
            </label>
            <input
              id="meeting-attendees-input"
              type="text"
              value={attendeesRaw}
              onChange={(e) => setAttendeesRaw(e.target.value)}
              placeholder="nome@empresa.com, cliente@empresa.com"
              className="w-full h-10 px-3.5 text-sm rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          {/* Integração Google Meet */}
          <div className="rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Video
                  className="w-4 h-4 text-[var(--accent-primary)] shrink-0"
                  aria-hidden="true"
                />
                <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                  Sala do Google Meet
                </span>
              </div>

              {isGoogleConnected ? (
                <button
                  type="button"
                  disabled={isGeneratingMeet || isBusy}
                  onClick={handleGenerateMeetClick}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--accent-primary)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {isGeneratingMeet ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Video className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{meetLink ? 'Gerar novo link' : 'Gerar link do Google Meet'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onConnectGoogle}
                  className="text-xs font-medium text-[var(--accent-primary)] hover:underline whitespace-nowrap shrink-0"
                >
                  Conectar Google para gerar link
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="meeting-link-input" className="sr-only">
                Link da sala do Google Meet
              </label>
              <input
                id="meeting-link-input"
                type="url"
                value={meetLink}
                onChange={(e) => setMeetLink(e.target.value)}
                placeholder="https://meet.google.com/..."
                className="flex-1 h-9 px-3 text-xs font-mono-tabular rounded-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
              {meetLink.trim() && (
                <button
                  type="button"
                  onClick={handleCopyMeetLink}
                  title="Copiar link"
                  aria-label="Copiar link do Google Meet"
                  className="inline-flex items-center gap-1 h-9 px-2.5 text-xs font-medium rounded-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {isGoogleConnected && !editingAppointment && (
              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={syncToGoogleCalendar}
                  onChange={(e) => setSyncToGoogleCalendar(e.target.checked)}
                  className="rounded border-[var(--border-strong)] text-blue-600 focus:ring-blue-500"
                />
                <span>Salvar e sincronizar no Google Calendar (gera Meet automaticamente se vazio)</span>
              </label>
            )}

            {isEditingGoogleEvent && (
              <p className="text-[11px] text-[var(--text-muted)]">
                Este compromisso está sincronizado com o Google Calendar. Ao salvar, você confirmará a atualização no seu calendário.
              </p>
            )}
          </div>

          {/* Pauta / Descrição */}
          <div className="space-y-1.5">
            <label
              htmlFor="meeting-desc-input"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Pauta ou observações (opcional)
            </label>
            <textarea
              id="meeting-desc-input"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Principais tópicos a abordar na reunião..."
              className="w-full p-3 text-sm rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)] resize-none"
            />
          </div>

          {/* Rodapé */}
          <div className="flex items-center justify-between gap-3 pt-4 border-t border-[var(--border-hairline)]">
            {editingAppointment && onRequestDelete ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onRequestDelete(editingAppointment)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Excluir
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={onClose}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isBusy || isGeneratingMeet}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>
                  {editingAppointment ? 'Salvar alterações' : 'Agendar compromisso'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
