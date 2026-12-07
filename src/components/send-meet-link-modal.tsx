import { FormEvent, useEffect, useState } from 'react';
import { Check, Copy, Mail, Send, X } from 'lucide-react';
import { Appointment, SendMeetEmailValues } from '@/src/types/agenda';
import { formatDateBR, formatFullDayTitle } from '@/src/utils/date-utils';

export interface SendMeetLinkModalProps {
  /** Controla visibilidade do modal */
  isOpen: boolean;
  /** Compromisso associado ao envio (ou link avulso) */
  appointment: Appointment | null;
  /** Link avulso caso seja enviado a partir do botão de sala instantânea */
  standaloneMeetLink?: string;
  /** Indica se a conta Google está conectada para disparo via Gmail */
  isGoogleConnected: boolean;
  /** Callback para fechar o modal */
  onClose: () => void;
  /** Callback para abrir o diálogo de confirmação antes do disparo real via Gmail */
  onRequestSend: (payload: SendMeetEmailValues) => void;
  /** Callback para conectar conta Google se necessário */
  onConnectGoogle: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Modal dedicado para compor e enviar o link do Google Meet por e-mail
 * diretamente através da ferramenta (via Gmail API após confirmação explícita).
 */
export function SendMeetLinkModal({
  isOpen,
  appointment,
  standaloneMeetLink = '',
  isGoogleConnected,
  onClose,
  onRequestSend,
  onConnectGoogle,
}: SendMeetLinkModalProps) {
  const [recipientsRaw, setRecipientsRaw] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const meetLink = appointment?.meetLink || standaloneMeetLink;
  const appointmentTitle = appointment?.title || 'Reunião rápida no Google Meet';
  const dateLabel = appointment ? formatFullDayTitle(appointment.date) : 'Hoje';
  const timeLabel = appointment
    ? `${appointment.startTime} – ${appointment.endTime}`
    : 'Acesso imediato';

  useEffect(() => {
    if (!isOpen) return;
    setRecipientsRaw(appointment?.attendees.join(', ') ?? '');
    setSubject(
      appointment
        ? `Convite: ${appointment.title} (${formatDateBR(appointment.date)} às ${appointment.startTime})`
        : 'Link da reunião no Google Meet'
    );
    setMessage(
      appointment
        ? `Olá! Segue o link do Google Meet para a nossa reunião "${appointment.title}".`
        : 'Olá! Segue o link da nossa call no Google Meet para entrarmos na sala.'
    );
    setCopied(false);
    setValidationError(null);
  }, [isOpen, appointment, standaloneMeetLink]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !meetLink) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(meetLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignora erro de clipboard
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parts = recipientsRaw
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (parts.length === 0) {
      setValidationError('Informe pelo menos um e-mail destinatário.');
      return;
    }

    const invalid = parts.filter((email) => !EMAIL_REGEX.test(email));
    if (invalid.length > 0) {
      setValidationError(`E-mail inválido: ${invalid.join(', ')}`);
      return;
    }

    if (!subject.trim()) {
      setValidationError('Informe o assunto do e-mail.');
      return;
    }

    onRequestSend({
      recipients: parts,
      subject: subject.trim(),
      message: message.trim(),
      meetLink,
      appointmentTitle,
      dateLabel,
      timeLabel,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-meet-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h2
              id="send-meet-modal-title"
              className="font-display text-base font-semibold text-[var(--text-primary)]"
            >
              Enviar link do Google Meet
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Resumo da sala e cópia rápida */}
          <div className="rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-3.5 space-y-1.5">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              {appointmentTitle}
            </p>
            <p className="text-xs text-[var(--text-muted)] font-mono-tabular">
              {dateLabel} · {timeLabel}
            </p>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs font-mono-tabular text-[var(--accent-primary)] truncate">
                {meetLink}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copiar link
                  </>
                )}
              </button>
            </div>
          </div>

          {!isGoogleConnected && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Conecte sua conta Google para enviar este link por e-mail diretamente pela ferramenta.
              </p>
              <button
                type="button"
                onClick={onConnectGoogle}
                className="text-xs font-semibold text-[var(--accent-primary)] hover:underline whitespace-nowrap shrink-0"
              >
                Conectar Google
              </button>
            </div>
          )}

          {validationError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-400"
            >
              {validationError}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="send-meet-recipients"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Destinatários (separe por vírgula)
            </label>
            <input
              id="send-meet-recipients"
              type="text"
              autoFocus
              value={recipientsRaw}
              onChange={(e) => {
                setRecipientsRaw(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="participante@empresa.com, equipe@empresa.com"
              className="w-full h-10 px-3.5 text-sm rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="send-meet-subject"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Assunto
            </label>
            <input
              id="send-meet-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full h-10 px-3.5 text-sm rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="send-meet-message"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Mensagem
            </label>
            <textarea
              id="send-meet-message"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-3 text-sm rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!isGoogleConnected}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Revisar e enviar</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
