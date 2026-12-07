import {
  Appointment,
  AppointmentFormValues,
  AppointmentSource,
  SendMeetEmailValues,
} from '@/src/types/agenda';
import { toISODate } from '@/src/utils/date-utils';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const MEET_API_BASE = 'https://meet.googleapis.com/v2/spaces';
const GMAIL_SEND_ENDPOINT = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

export class GoogleWorkspaceAuthError extends Error {
  constructor(message = 'Sua sessão do Google expirou. Conecte novamente para continuar.') {
    super(message);
    this.name = 'GoogleWorkspaceAuthError';
  }
}

interface GoogleCalendarEventResponse {
  id: string;
  summary?: string;
  description?: string;
  htmlLink?: string;
  hangoutLink?: string;
  updated?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: Array<{ email?: string }>;
  conferenceData?: {
    entryPoints?: Array<{ entryPointType?: string; uri?: string }>;
  };
}

/** Extrai o link do Google Meet a partir de hangoutLink ou conferenceData */
function extractMeetLink(event: GoogleCalendarEventResponse): string {
  if (event.hangoutLink) return event.hangoutLink;
  const videoEntry = event.conferenceData?.entryPoints?.find(
    (entry) => entry.entryPointType === 'video' && Boolean(entry.uri)
  );
  return videoEntry?.uri ?? '';
}

/** Formata hora local HH:mm a partir de um objeto Date */
function formatTimeHHMM(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/** Converte um evento retornado pelo Google Calendar em Appointment tipado */
function mapGoogleEventToAppointment(event: GoogleCalendarEventResponse): Appointment {
  const startRaw = event.start?.dateTime ?? event.start?.date;
  const endRaw = event.end?.dateTime ?? event.end?.date;

  let date = toISODate(new Date());
  let startTime = '09:00';
  let endTime = '10:00';

  if (event.start?.dateTime) {
    const startDate = new Date(event.start.dateTime);
    if (!Number.isNaN(startDate.getTime())) {
      date = toISODate(startDate);
      startTime = formatTimeHHMM(startDate);
    }
  } else if (event.start?.date) {
    date = event.start.date;
    startTime = '00:00';
  }

  if (event.end?.dateTime) {
    const endDate = new Date(event.end.dateTime);
    if (!Number.isNaN(endDate.getTime())) {
      endTime = formatTimeHHMM(endDate);
    }
  } else if (endRaw) {
    endTime = '23:59';
  }

  const attendees = (event.attendees ?? [])
    .map((a) => a.email?.trim() ?? '')
    .filter(Boolean);

  return {
    id: `gcal-${event.id}`,
    googleEventId: event.id,
    title: event.summary?.trim() || 'Compromisso sem título',
    description: event.description?.trim() || '',
    date,
    startTime,
    endTime,
    attendees,
    meetLink: extractMeetLink(event),
    source: AppointmentSource.GOOGLE_CALENDAR,
    htmlLink: event.htmlLink,
    updatedAt: event.updated ?? new Date().toISOString(),
  };
}

/** Monta data/hora ISO com offset local para envio ao Google Calendar */
function buildLocalRFC3339(dateISO: string, timeHHMM: string): string {
  const [year, month, day] = dateISO.split('-').map(Number);
  const [hours, minutes] = timeHHMM.split(':').map(Number);
  const localDate = new Date(year, (month || 1) - 1, day || 1, hours || 0, minutes || 0, 0);
  const offsetMinutes = -localDate.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMinutes);
  const offsetH = String(Math.floor(absOffset / 60)).padStart(2, '0');
  const offsetM = String(absOffset % 60).padStart(2, '0');

  const yyyy = localDate.getFullYear();
  const mm = String(localDate.getMonth() + 1).padStart(2, '0');
  const dd = String(localDate.getDate()).padStart(2, '0');
  const hh = String(localDate.getHours()).padStart(2, '0');
  const min = String(localDate.getMinutes()).padStart(2, '0');

  return `${yyyy}-${mm}-${dd}T${hh}:${min}:00${sign}${offsetH}:${offsetM}`;
}

/** Trata respostas HTTP de APIs do Google Workspace com mensagens amigáveis em pt-BR */
async function handleGoogleResponse<T>(res: Response, fallbackMessage: string): Promise<T> {
  if (res.status === 401) {
    throw new GoogleWorkspaceAuthError();
  }
  if (!res.ok) {
    let apiMsg = fallbackMessage;
    try {
      const errorJson = (await res.json()) as { error?: { message?: string } };
      if (errorJson?.error?.message) {
        apiMsg = `${fallbackMessage} (${errorJson.error.message})`;
      }
    } catch {
      // Usa mensagem padrão
    }
    throw new Error(apiMsg);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

/**
 * Lista compromissos do Google Calendar dentro do intervalo informado.
 */
export async function listGoogleCalendarEvents(
  accessToken: string,
  timeMinISO: string,
  timeMaxISO: string
): Promise<Appointment[]> {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    timeMin: timeMinISO,
    timeMax: timeMaxISO,
    maxResults: '100',
  });

  const res = await fetch(`${CALENDAR_API_BASE}?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const data = await handleGoogleResponse<{ items?: GoogleCalendarEventResponse[] }>(
    res,
    'Não foi possível carregar os compromissos do Google Calendar.'
  );

  return (data.items ?? []).map(mapGoogleEventToAppointment);
}

/**
 * Cria uma sala instantânea no Google Meet via API v2 e retorna a URL da reunião.
 */
export async function createGoogleMeetSpace(accessToken: string): Promise<{
  meetingUri: string;
  meetingCode: string;
}> {
  const res = await fetch(MEET_API_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });

  const data = await handleGoogleResponse<{
    meetingUri?: string;
    meetingCode?: string;
  }>(res, 'Não foi possível gerar o link da sala no Google Meet.');

  if (!data.meetingUri) {
    throw new Error('A API do Google Meet não retornou o link da sala.');
  }

  return {
    meetingUri: data.meetingUri,
    meetingCode: data.meetingCode ?? '',
  };
}

/**
 * Cria um compromisso no Google Calendar com opção de gerar conferência do Google Meet
 * e convidar participantes automaticamente.
 */
export async function createGoogleCalendarEvent(
  accessToken: string,
  values: AppointmentFormValues
): Promise<Appointment> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  const descriptionParts = [values.description.trim()];
  if (values.meetLink.trim() && !values.generateGoogleMeet) {
    descriptionParts.push(`Link do Google Meet: ${values.meetLink.trim()}`);
  }

  const body: Record<string, unknown> = {
    summary: values.title.trim(),
    description: descriptionParts.filter(Boolean).join('\n\n'),
    start: {
      dateTime: buildLocalRFC3339(values.date, values.startTime),
      timeZone,
    },
    end: {
      dateTime: buildLocalRFC3339(values.date, values.endTime),
      timeZone,
    },
  };

  if (values.attendees.length > 0) {
    body.attendees = values.attendees.map((email) => ({ email }));
  }

  if (values.meetLink.trim() && !values.generateGoogleMeet) {
    body.location = values.meetLink.trim();
  }

  if (values.generateGoogleMeet && !values.meetLink.trim()) {
    body.conferenceData = {
      createRequest: {
        requestId: `diakanban-meet-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        conferenceSolutionKey: { type: 'hangoutsMeet' },
      },
    };
  }

  const params = new URLSearchParams({
    conferenceDataVersion: '1',
    sendUpdates: values.attendees.length > 0 ? 'all' : 'none',
  });

  const res = await fetch(`${CALENDAR_API_BASE}?${params.toString()}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const created = await handleGoogleResponse<GoogleCalendarEventResponse>(
    res,
    'Não foi possível criar o compromisso no Google Calendar.'
  );

  const mapped = mapGoogleEventToAppointment(created);
  // Caso o usuário tenha gerado o link via Meet API v2 antes de salvar no Calendar
  if (!mapped.meetLink && values.meetLink.trim()) {
    mapped.meetLink = values.meetLink.trim();
  }
  return mapped;
}

/**
 * Atualiza um compromisso existente no Google Calendar.
 */
export async function updateGoogleCalendarEvent(
  accessToken: string,
  googleEventId: string,
  values: AppointmentFormValues
): Promise<Appointment> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  const body: Record<string, unknown> = {
    summary: values.title.trim(),
    description: values.description.trim(),
    start: {
      dateTime: buildLocalRFC3339(values.date, values.startTime),
      timeZone,
    },
    end: {
      dateTime: buildLocalRFC3339(values.date, values.endTime),
      timeZone,
    },
    attendees: values.attendees.map((email) => ({ email })),
  };

  if (values.meetLink.trim()) {
    body.location = values.meetLink.trim();
  }

  const params = new URLSearchParams({
    conferenceDataVersion: '1',
    sendUpdates: values.attendees.length > 0 ? 'all' : 'none',
  });

  const res = await fetch(
    `${CALENDAR_API_BASE}/${encodeURIComponent(googleEventId)}?${params.toString()}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  const updated = await handleGoogleResponse<GoogleCalendarEventResponse>(
    res,
    'Não foi possível atualizar o compromisso no Google Calendar.'
  );

  const mapped = mapGoogleEventToAppointment(updated);
  if (!mapped.meetLink && values.meetLink.trim()) {
    mapped.meetLink = values.meetLink.trim();
  }
  return mapped;
}

/**
 * Exclui um compromisso do Google Calendar.
 */
export async function deleteGoogleCalendarEvent(
  accessToken: string,
  googleEventId: string
): Promise<void> {
  const res = await fetch(`${CALENDAR_API_BASE}/${encodeURIComponent(googleEventId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  await handleGoogleResponse<void>(
    res,
    'Não foi possível excluir o compromisso do Google Calendar.'
  );
}

/** Codifica texto UTF-8 em Base64 URL-safe conforme exigido pela Gmail API */
function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Codifica cabeçalho de assunto UTF-8 para suportar acentuação em português */
function encodeMimeHeader(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

/**
 * Envia o link do Google Meet e os detalhes da reunião por e-mail usando a Gmail API.
 */
export async function sendMeetLinkViaGmail(
  accessToken: string,
  payload: SendMeetEmailValues
): Promise<void> {
  const toHeader = payload.recipients.join(', ');
  const bodyLines = [
    payload.message.trim(),
    '',
    `Compromisso: ${payload.appointmentTitle}`,
    `Data: ${payload.dateLabel}`,
    `Horário: ${payload.timeLabel}`,
    `Link do Google Meet: ${payload.meetLink}`,
    '',
    'Enviado via DiaKanban',
  ];

  const rawMessage = [
    `To: ${toHeader}`,
    `Subject: ${encodeMimeHeader(payload.subject.trim())}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    bodyLines.join('\r\n'),
  ].join('\r\n');

  const res = await fetch(GMAIL_SEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      raw: encodeBase64Url(rawMessage),
    }),
  });

  await handleGoogleResponse<{ id?: string }>(
    res,
    'Não foi possível enviar o e-mail com o link do Google Meet.'
  );
}
