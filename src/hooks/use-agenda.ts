import { useCallback, useEffect, useMemo, useState } from 'react';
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
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '@/src/services/firebase';
import {
  clearGoogleAccessToken,
  getGoogleAccessToken,
  signInWithGoogle,
  subscribeGoogleAccessToken,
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
import { getTodayISO, parseISODate } from '@/src/utils/date-utils';

const MAX_TITLE_LEN = 200;
const MAX_DESC_LEN = 2000;
const MAX_ATTENDEES = 20;
const MAX_EMAIL_LEN = 160;
const MAX_MEET_LINK_LEN = 500;

function generateSafeAppointmentId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `appt-${crypto.randomUUID()}`.slice(0, 128);
  }
  return `appt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`.slice(0, 128);
}

function timestampToISO(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: unknown }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return typeof value === 'string' ? value : new Date().toISOString();
}

function sanitizeTimeHHMM(val: string, fallback: string): string {
  return /^\d{2}:\d{2}$/.test(val) ? val : fallback;
}

function sanitizeDateISO(val: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : getTodayISO();
}

function sanitizeAttendees(list: string[]): string[] {
  return list
    .map((e) => e.trim().slice(0, MAX_EMAIL_LEN))
    .filter(Boolean)
    .slice(0, MAX_ATTENDEES);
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
  connectWorkspace: (referenceISO?: string) => Promise<void>;
  disconnectWorkspaceToken: () => void;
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
 * Hook da agenda de compromissos e reuniões:
 * - Compromissos privados salvos em `/users/{uid}/appointments` (Firestore isolado por usuário)
 * - Compromissos do Google Calendar, Google Meet e Gmail sincronizados quando o token Workspace está ativo em memória
 */
export function useAgenda(user: User | null, profileReady: boolean): UseAgendaReturn {
  const [cloudAppointments, setCloudAppointments] = useState<Appointment[]>([]);
  const [googleAppointments, setGoogleAppointments] = useState<Appointment[]>([]);
  const [hasWorkspaceToken, setHasWorkspaceToken] = useState<boolean>(() =>
    Boolean(getGoogleAccessToken())
  );
  const [isAuthenticating, setIsAuthenticating] = useState<boolean>(false);
  const [isSyncingCalendar, setIsSyncingCalendar] = useState<boolean>(false);
  const [isBusyAction, setIsBusyAction] = useState<boolean>(false);
  const [agendaError, setAgendaError] = useState<string | null>(null);
  const [agendaFeedback, setAgendaFeedback] = useState<string | null>(null);

  const uid = user?.uid ?? null;

  const notifyAgendaFeedback = useCallback((msg: string) => {
    setAgendaFeedback(msg);
  }, []);

  useEffect(() => {
    if (!agendaFeedback) return;
    const timer = window.setTimeout(() => setAgendaFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [agendaFeedback]);

  // Observa o token de acesso do Google Workspace em memória
  useEffect(() => {
    setHasWorkspaceToken(Boolean(getGoogleAccessToken()));
    return subscribeGoogleAccessToken((token) => {
      setHasWorkspaceToken(Boolean(token));
      if (!token) {
        setGoogleAppointments([]);
      }
    });
  }, []);

  // Assina em tempo real a subcoleção isolada `/users/{uid}/appointments` no Firestore
  useEffect(() => {
    if (!uid || !profileReady) {
      setCloudAppointments([]);
      setGoogleAppointments([]);
      return;
    }

    const collectionPath = `users/${uid}/appointments`;
    const apptQuery = query(
      collection(db, 'users', uid, 'appointments'),
      where('ownerId', '==', uid),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      apptQuery,
      (snapshot) => {
        const items: Appointment[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: typeof data.id === 'string' ? data.id : docSnap.id,
            title: typeof data.title === 'string' ? data.title : 'Compromisso',
            description: typeof data.description === 'string' ? data.description : '',
            date: sanitizeDateISO(typeof data.date === 'string' ? data.date : ''),
            startTime: sanitizeTimeHHMM(
              typeof data.startTime === 'string' ? data.startTime : '',
              '09:00'
            ),
            endTime: sanitizeTimeHHMM(
              typeof data.endTime === 'string' ? data.endTime : '',
              '10:00'
            ),
            attendees: Array.isArray(data.attendees)
              ? data.attendees.filter((a): a is string => typeof a === 'string')
              : [],
            meetLink: typeof data.meetLink === 'string' ? data.meetLink : '',
            source: AppointmentSource.LOCAL,
            updatedAt: timestampToISO(data.updatedAt),
          };
        });
        setCloudAppointments(items);
      },
      (err) => {
        setAgendaError('Não foi possível sincronizar seus compromissos salvos.');
        try {
          handleFirestoreError(err, OperationType.LIST, collectionPath);
        } catch {
          // Log estruturado já emitido
        }
      }
    );

    return unsubscribe;
  }, [uid, profileReady]);

  const handleWorkspaceError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof GoogleWorkspaceAuthError) {
      clearGoogleAccessToken();
      setAgendaError(err.message);
      return;
    }
    const message = err instanceof Error ? err.message : fallback;
    setAgendaError(message);
  }, []);

  const syncGoogleCalendar = useCallback(
    async (referenceISO: string) => {
      const token = getGoogleAccessToken();
      if (!token) return;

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

  // Sincroniza automaticamente o Google Calendar quando o usuário entra com token Workspace ativo
  useEffect(() => {
    if (uid && hasWorkspaceToken) {
      void syncGoogleCalendar(getTodayISO());
    }
  }, [uid, hasWorkspaceToken, syncGoogleCalendar]);

  const connectWorkspace = useCallback(
    async (referenceISO = getTodayISO()) => {
      setIsAuthenticating(true);
      setAgendaError(null);
      try {
        const session = await signInWithGoogle(true);
        if (session.accessToken) {
          notifyAgendaFeedback('Google Calendar, Meet e Gmail prontos para uso.');
          await syncGoogleCalendar(referenceISO);
        }
      } catch (err) {
        const message =
          err instanceof Error && err.message.includes('popup-closed-by-user')
            ? 'Autorização cancelada antes de concluir.'
            : 'Não foi possível renovar a conexão com o Google Workspace.';
        setAgendaError(message);
      } finally {
        setIsAuthenticating(false);
      }
    },
    [notifyAgendaFeedback, syncGoogleCalendar]
  );

  const disconnectWorkspaceToken = useCallback(() => {
    clearGoogleAccessToken();
    setGoogleAppointments([]);
    notifyAgendaFeedback('Integração do Google Calendar/Meet pausada nesta sessão.');
  }, [notifyAgendaFeedback]);

  const generateInstantMeetLink = useCallback(async (): Promise<string> => {
    const token = getGoogleAccessToken();
    if (!token) {
      throw new GoogleWorkspaceAuthError(
        'Ative a conexão Google Workspace na aba Reuniões e Calls para gerar um link do Google Meet.'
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
      if (!uid) {
        throw new Error('Usuário não autenticado.');
      }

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

        // Persistência privada no Firestore `/users/{uid}/appointments`
        const safeTitle = values.title.trim().slice(0, MAX_TITLE_LEN);
        const safeDesc = values.description.trim().slice(0, MAX_DESC_LEN);
        const safeDate = sanitizeDateISO(values.date);
        const safeStart = sanitizeTimeHHMM(values.startTime, '09:00');
        const safeEnd = sanitizeTimeHHMM(values.endTime, '10:00');
        const safeAttendees = sanitizeAttendees(values.attendees);
        const safeMeetLink = values.meetLink.trim().slice(0, MAX_MEET_LINK_LEN);

        if (existing) {
          const path = `users/${uid}/appointments/${existing.id}`;
          try {
            await updateDoc(doc(db, 'users', uid, 'appointments', existing.id), {
              title: safeTitle,
              description: safeDesc,
              date: safeDate,
              startTime: safeStart,
              endTime: safeEnd,
              attendees: safeAttendees,
              meetLink: safeMeetLink,
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, path);
          }
          notifyAgendaFeedback('Compromisso atualizado na sua agenda.');
          return {
            ...existing,
            title: safeTitle,
            description: safeDesc,
            date: safeDate,
            startTime: safeStart,
            endTime: safeEnd,
            attendees: safeAttendees,
            meetLink: safeMeetLink,
            updatedAt: new Date().toISOString(),
          };
        }

        const newId = generateSafeAppointmentId();
        const path = `users/${uid}/appointments/${newId}`;
        try {
          await setDoc(doc(db, 'users', uid, 'appointments', newId), {
            id: newId,
            ownerId: uid,
            title: safeTitle,
            description: safeDesc,
            date: safeDate,
            startTime: safeStart,
            endTime: safeEnd,
            attendees: safeAttendees,
            meetLink: safeMeetLink,
            source: 'local',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }

        notifyAgendaFeedback('Compromisso salvo na sua agenda.');
        return {
          id: newId,
          title: safeTitle,
          description: safeDesc,
          date: safeDate,
          startTime: safeStart,
          endTime: safeEnd,
          attendees: safeAttendees,
          meetLink: safeMeetLink,
          source: AppointmentSource.LOCAL,
          updatedAt: new Date().toISOString(),
        };
      } catch (err) {
        handleWorkspaceError(err, 'Não foi possível salvar o compromisso.');
        throw err;
      } finally {
        setIsBusyAction(false);
      }
    },
    [uid, handleWorkspaceError, notifyAgendaFeedback]
  );

  const removeAppointment = useCallback(
    async (appointment: Appointment): Promise<void> => {
      if (!uid) return;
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

        const path = `users/${uid}/appointments/${appointment.id}`;
        try {
          await deleteDoc(doc(db, 'users', uid, 'appointments', appointment.id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
        notifyAgendaFeedback('Compromisso removido da sua agenda.');
      } catch (err) {
        handleWorkspaceError(err, 'Não foi possível remover o compromisso.');
        throw err;
      } finally {
        setIsBusyAction(false);
      }
    },
    [uid, handleWorkspaceError, notifyAgendaFeedback]
  );

  const sendMeetEmail = useCallback(
    async (payload: SendMeetEmailValues): Promise<void> => {
      const token = getGoogleAccessToken();
      if (!token) {
        throw new GoogleWorkspaceAuthError(
          'Ative a conexão Google Workspace para enviar o link do Google Meet por e-mail.'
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

  const appointments = useMemo(() => {
    return [...cloudAppointments, ...googleAppointments].sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      return a.startTime.localeCompare(b.startTime);
    });
  }, [cloudAppointments, googleAppointments]);

  return {
    appointments,
    googleUser: user,
    isGoogleConnected: hasWorkspaceToken,
    isAuthenticating,
    isSyncingCalendar,
    isBusyAction,
    agendaError,
    agendaFeedback,
    clearAgendaError: () => setAgendaError(null),
    clearAgendaFeedback: () => setAgendaFeedback(null),
    notifyAgendaFeedback,
    connectWorkspace,
    disconnectWorkspaceToken,
    syncGoogleCalendar,
    generateInstantMeetLink,
    saveAppointment,
    removeAppointment,
    sendMeetEmail,
  };
}
