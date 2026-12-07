/**
 * Tipos centrais para o controle de agenda de compromissos, reuniões e calls
 * com integração ao Google Calendar, Google Meet e Gmail.
 */

export enum AppointmentSource {
  LOCAL = 'local',
  GOOGLE_CALENDAR = 'google_calendar',
}

export interface Appointment {
  /** Identificador único do compromisso (ou eventId do Google Calendar) */
  id: string;
  /** Título da reunião ou call */
  title: string;
  /** Pauta ou observações do compromisso */
  description: string;
  /** Data no formato ISO local YYYY-MM-DD */
  date: string;
  /** Hora de início HH:mm */
  startTime: string;
  /** Hora de término HH:mm */
  endTime: string;
  /** E-mails dos participantes convidados */
  attendees: string[];
  /** Link da sala do Google Meet, quando disponível */
  meetLink: string;
  /** Origem do registro (Agenda Local ou Google Calendar) */
  source: AppointmentSource;
  /** ID do evento no Google Calendar quando sincronizado */
  googleEventId?: string;
  /** Link direto para abrir o evento no Google Calendar */
  htmlLink?: string;
  /** Timestamp ISO de criação/atualização */
  updatedAt: string;
}

export interface AppointmentFormValues {
  title: string;
  description: string;
  date: string;
  startTime: string;
  endTime: string;
  attendees: string[];
  meetLink: string;
  syncToGoogleCalendar: boolean;
  generateGoogleMeet: boolean;
}

export interface SendMeetEmailValues {
  recipients: string[];
  subject: string;
  message: string;
  meetLink: string;
  appointmentTitle: string;
  dateLabel: string;
  timeLabel: string;
}
