import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  clearGoogleAccessToken,
  getGoogleAccessToken,
  initGoogleAuth,
  signInWithGoogle,
  signOutGoogle,
} from '@/src/services/google-auth';
import {
  GoogleWorkspaceAuthError,
  createGoogleCalendarEvent,
  createGoogleMeetSpace,
  deleteGoogleCalendarEvent,
  listGoogleCalendarEvents,
  sendMeetLinkViaGmail,
  updateGoogleCalendarEvent,
} from '@/src/services/google-workspace';
import {
  Appointment,
  AppointmentFormValues,
  AppointmentSource,
  SendMeetEmailValues,
} from '@/src/types/agenda';
import { addDaysISO, getTodayISO, parseISODate } from '@/src/utils/date-utils';

const LOCAL_AGENDA_STORAGE_KEY = 'diakanban:appointments:v1';

/** Cria compromissos iniciais locais de exemplo ancorados na data atual */
function createSeedAppointments(): Appointment[] {
  const today = getTodayISO();
  const nowISO = new Date().toISOString();
  return [
    {
      id: 'local-appt-1',
      title: 'Alinhamento rápido da semana',
      description: 'Revisar prioridades em andamento e definir entregas da semana.',
      date: today,
      startTime: '10:00',
      endTime: '10:30',
      attendees: [],
      meetLink: '',
      source: AppointmentSource.LOCAL,
      updatedAt: nowISO,
    },
    {
      id: 'local-appt-2',
      title: 'Call de acompanhamento com cliente',
      description: 'Apresentar cronograma atualizado e tirar dúvidas sobre próximas etapas.',
      date: addDaysISO(today, 1),
      startTime: '14:30',
      endTime: '15:15',
      attendees: [],
      meetLink: '',
      source: AppointmentSource.LOCAL,
      updatedAt: nowISO,
    },
  ];
}

function generateLocalAppointmentId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `local-appt-${crypto.randomUUID()}`;
  }
  return `local-appt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isValidLocalAppointment(item: unknown): item is Appointment {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.date === 'string' &&
    typeof candidate.startTime === 'string' &&
    typeof candidate.endTime === 'string'
  );
}

export interface UseAgendaReturn {
  appointments: Appointment[];
  googleUser: User | null;
  isGoogleConnected: boolean;
  isAuthenticating: boolean;
  isSyncingCalendar: boolean;
  isBusyAction: boolean;
  agendaError: string | null;
  agendaFeedback: string | null;
  clearAgendaError: () => void;
  clearAgendaFeedback: () => void;
  notifyAgendaFeedback: (msg: string) => void;
  connectGoogle: (referenceISO?: string) => Promise<void>;
  disconnectGoogle: () => Promise<void>;
  syncGoogleCalendar: (referenceISO: string) => Promise<void>;
  generateInstantMeetLink: () => Promise<string>;
  saveAppointment: (
    values: AppointmentFormValues,
    existing?: Appointment | null
  ) => Promise<Appointment>;
  removeAppointment: (appointment: Appointment) => Promise<void>;
  sendMeetEmail: (payload: SendMeetEmailValues) => Promise<void>;
}

/**
 * Hook de gerenciamento da agenda de compromissos, reuniões e calls
 * integrando armazenamento local com Google Calendar, Google Meet e Gmail.
 */
export function useAgenda(): UseAgendaReturn {
  const [localAppointments, setLocalAppointments] = useState<Appointment[]>([]);
  const [googleAppointments, setGoogleAppointments] = useState<Appointment[]>([]);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [isGoogleConnected, setIsGoogleConnected] = useState<boolean>(false);
  const [isAuthenticating, setIsAuthenticating] = useState<boolean>(false);
  const [isSyncingCalendar, setIsSyncingCalendar] = useState<boolean>(false);
  const [isBusyAction, setIsBusyAction] = useState<boolean>(false);
  const [agendaError, setAgendaError] = useState<string | null>(null);
  const [agendaFeedback, setAgendaFeedback] = useState<string | null>(null);

  const notifyAgendaFeedback = useCallback((msg: string) => {
    setAgendaFeedback(msg);
  }, []);

  // Limpa feedback automaticamente após 4 segundos
  useEffect(() => {
    if (!agendaFeedback) return;
    const timer = window.setTimeout(() => setAgendaFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [agendaFeedback]);

  // Carrega compromissos locais do localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(LOCAL_AGENDA_STORAGE_KEY);
      if (!raw) {
        const seeded = createSeedAppointments();
        setLocalAppointments(seeded);
        window.localStorage.setItem(LOCAL_AGENDA_STORAGE_KEY, JSON.stringify(seeded));
      } else {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setLocalAppointments(
            parsed.filter(isValidLocalAppointment).map((a) => ({
              ...a,
              attendees: Array.isArray(a.attendees) ? a.attendees : [],
              meetLink: typeof a.meetLink === 'string' ? a.meetLink : '',
              source: AppointmentSource.LOCAL,
            }))
          );
        }
      }
    } catch {
      setLocalAppointments(createSeedAppointments());
    }
  }, []);

  const persistLocal = useCallback((next: Appointment[]) => {
    try {
      window.localStorage.setItem(LOCAL_AGENDA_STORAGE_KEY, JSON.stringify(next));
    } catch (err) {
      console.error('Erro ao salvar agenda local:', err);
    }
  }, []);

  // Observa estado de autenticação do Firebase Auth
  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (session) => {
        setGoogleUser(session.user);
        setIsGoogleConnected(true);
      },
      () => {
        setGoogleUser(null);
        setIsGoogleConnected(false);
        setGoogleAppointments([]);
      }
    );
    return unsubscribe;
  }, []);

  const handleWorkspaceError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof GoogleWorkspaceAuthError) {
      clearGoogleAccessToken();
      setIsGoogleConnected(false);
      setGoogleUser(null);
      setAgendaError(err.message);
      return;
    }
    const message = err instanceof Error ? err.message : fallback;
    setAgendaError(message);
  }, []);

  const syncGoogleCalendar = useCallback(
    async (referenceISO: string) => {
      const token = getGoogleAccessToken();
      if (!token) {
        setIsGoogleConnected(false);
        return;
      }

      setIsSyncingCalendar(true);
      setAgendaError(null);
      try {
        const refDate = parseISODate(referenceISO);
        const start = new Date(refDate);
        start.setDate(start.getDate() - 10);
        start.setHours(0, 0, 0, 0);

        const end = new Date(refDate);
        end.setDate(end.getDate() + 30);
        end.setHours(23, 59, 59, 999);

        const events = await listGoogleCalendarEvents(
          token,
          start.toISOString(),
          end.toISOString()
        );
        setGoogleAppointments(events);
      } catch (err) {
        handleWorkspaceError(err, 'Não foi possível sincronizar o Google Calendar.');
      } finally {
        setIsSyncingCalendar(false);
      }
    },
    [handleWorkspaceError]
  );

  const connectGoogle = useCallback(
    async (referenceISO = getTodayISO()) => {
      setIsAuthenticating(true);
      setAgendaError(null);
      try {
        const session = await signInWithGoogle();
        setGoogleUser(session.user);
        setIsGoogleConnected(true);
        notifyAgendaFeedback('Conta Google conectada com sucesso.');
        await syncGoogleCalendar(referenceISO);
      } catch (err) {
        const message =
          err instanceof Error && err.message.includes('popup-closed-by-user')
            ? 'Conexão cancelada antes de concluir o login.'
            : 'Não foi possível conectar com a conta Google. Tente novamente.';
        setAgendaError(message);
      } finally {
        setIsAuthenticating(false);
      }
    },
    [notifyAgendaFeedback, syncGoogleCalendar]
  );

  const disconnectGoogle = useCallback(async () => {
    try {
      await signOutGoogle();
      setGoogleUser(null);
      setIsGoogleConnected(false);
      setGoogleAppointments([]);
      notifyAgendaFeedback('Conta Google desconectada.');
    } catch {
      setAgendaError('Não foi possível desconectar a conta Google.');
    }
  }, [notifyAgendaFeedback]);

  const generateInstantMeetLink = useCallback(async (): Promise<string> => {
    const token = getGoogleAccessToken();
    if (!token) {
      setIsGoogleConnected(false);
      throw new GoogleWorkspaceAuthError(
        'Conecte sua conta Google para gerar um link real do Google Meet.'
      );
    }

    setIsBusyAction(true);
    setAgendaError(null);
    try {
      const space = await createGoogleMeetSpace(token);
      notifyAgendaFeedback('Link do Google Meet gerado com sucesso.');
      return space.meetingUri;
    } catch (err) {
      handleWorkspaceError(err, 'Erro ao gerar sala do Google Meet.');
      throw err;
    } finally {
      setIsBusyAction(false);
    }
  }, [handleWorkspaceError, notifyAgendaFeedback]);

  const saveAppointment = useCallback(
    async (
      values: AppointmentFormValues,
      existing?: Appointment | null
    ): Promise<Appointment> => {
      setIsBusyAction(true);
      setAgendaError(null);
      try {
        const token = getGoogleAccessToken();
        const shouldUseGoogle =
          Boolean(token) &&
          (existing?.source === AppointmentSource.GOOGLE_CALENDAR ||
            (!existing && values.syncToGoogleCalendar));

        if (shouldUseGoogle && token) {
          if (existing?.googleEventId) {
            const updated = await updateGoogleCalendarEvent(
              token,
              existing.googleEventId,
              values
            );
            setGoogleAppointments((prev) =>
              prev.map((item) => (item.id === existing.id ? updated : item))
            );
            notifyAgendaFeedback('Compromisso atualizado no Google Calendar.');
            return updated;
          }

          const created = await createGoogleCalendarEvent(token, values);
          setGoogleAppointments((prev) => [...prev, created]);
          notifyAgendaFeedback('Compromisso agendado no Google Calendar.');
          return created;
        }

        // Persistência na agenda local
        const nowISO = new Date().toISOString();
        if (existing) {
          const updatedLocal: Appointment = {
            ...existing,
            title: values.title.trim(),
            description: values.description.trim(),
            date: values.date,
            startTime: values.startTime,
            endTime: values.endTime,
            attendees: values.attendees,
            meetLink: values.meetLink.trim(),
            updatedAt: nowISO,
          };
          setLocalAppointments((prev) => {
            const next = prev.map((item) =>
              item.id === existing.id ? updatedLocal : item
            );
            persistLocal(next);
            return next;
          });
          notifyAgendaFeedback('Compromisso atualizado na agenda.');
          return updatedLocal;
        }

        const createdLocal: Appointment = {
          id: generateLocalAppointmentId(),
          title: values.title.trim(),
          description: values.description.trim(),
          date: values.date,
          startTime: values.startTime,
          endTime: values.endTime,
          attendees: values.attendees,
          meetLink: values.meetLink.trim(),
          source: AppointmentSource.LOCAL,
          updatedAt: nowISO,
        };
        setLocalAppointments((prev) => {
          const next = [...prev, createdLocal];
          persistLocal(next);
          return next;
        });
        notifyAgendaFeedback('Compromisso agendado com sucesso.');
        return createdLocal;
      } catch (err) {
        handleWorkspaceError(err, 'Não foi possível salvar o compromisso.');
        throw err;
      } finally {
        setIsBusyAction(false);
      }
    },
    [handleWorkspaceError, notifyAgendaFeedback, persistLocal]
  );

  const removeAppointment = useCallback(
    async (appointment: Appointment): Promise<void> => {
      setIsBusyAction(true);
      setAgendaError(null);
      try {
        if (
          appointment.source === AppointmentSource.GOOGLE_CALENDAR &&
          appointment.googleEventId
        ) {
          const token = getGoogleAccessToken();
          if (!token) {
            throw new GoogleWorkspaceAuthError();
          }
          await deleteGoogleCalendarEvent(token, appointment.googleEventId);
          setGoogleAppointments((prev) =>
            prev.filter((item) => item.id !== appointment.id)
          );
          notifyAgendaFeedback('Compromisso removido do Google Calendar.');
          return;
        }

        setLocalAppointments((prev) => {
          const next = prev.filter((item) => item.id !== appointment.id);
          persistLocal(next);
          return next;
        });
        notifyAgendaFeedback('Compromisso removido da agenda.');
      } catch (err) {
        handleWorkspaceError(err, 'Não foi possível remover o compromisso.');
        throw err;
      } finally {
        setIsBusyAction(false);
      }
    },
    [handleWorkspaceError, notifyAgendaFeedback, persistLocal]
  );

  const sendMeetEmail = useCallback(
    async (payload: SendMeetEmailValues): Promise<void> => {
      const token = getGoogleAccessToken();
      if (!token) {
        setIsGoogleConnected(false);
        throw new GoogleWorkspaceAuthError(
          'Conecte sua conta Google para enviar o link do Google Meet por e-mail.'
        );
      }

      setIsBusyAction(true);
      setAgendaError(null);
      try {
        await sendMeetLinkViaGmail(token, payload);
        notifyAgendaFeedback(
          `Link do Google Meet enviado para ${payload.recipients.length} ${
            payload.recipients.length === 1 ? 'destinatário' : 'destinatários'
          }.`
        );
      } catch (err) {
        handleWorkspaceError(err, 'Não foi possível enviar o e-mail com o link.');
        throw err;
      } finally {
        setIsBusyAction(false);
      }
    },
    [handleWorkspaceError, notifyAgendaFeedback]
  );

  // Combina e ordena cronologicamente compromissos locais e do Google Calendar
  const appointments = useMemo(() => {
    return [...localAppointments, ...googleAppointments].sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      return a.startTime.localeCompare(b.startTime);
    });
  }, [localAppointments, googleAppointments]);

  return {
    appointments,
    googleUser,
    isGoogleConnected,
    isAuthenticating,
    isSyncingCalendar,
    isBusyAction,
    agendaError,
    agendaFeedback,
    clearAgendaError: () => setAgendaError(null),
    clearAgendaFeedback: () => setAgendaFeedback(null),
    notifyAgendaFeedback,
    connectGoogle,
    disconnectGoogle,
    syncGoogleCalendar,
    generateInstantMeetLink,
    saveAppointment,
    removeAppointment,
    sendMeetEmail,
  };
}
