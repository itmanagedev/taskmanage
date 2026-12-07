/**
 * Utilitários de data locais (sem desvios de fuso horário UTC) em pt-BR.
 */

const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAYS_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];
const MONTHS_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];
const MONTHS_FULL = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/** Converte um objeto Date em string local YYYY-MM-DD */
export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Converte uma string YYYY-MM-DD em objeto Date local ao meio-dia (evita bugs de DST) */
export function parseISODate(iso: string): Date {
  const [yearStr, monthStr, dayStr] = iso.split('-');
  const year = Number(yearStr) || new Date().getFullYear();
  const month = (Number(monthStr) || 1) - 1;
  const day = Number(dayStr) || 1;
  return new Date(year, month, day, 12, 0, 0, 0);
}

/** Retorna a data de hoje no formato YYYY-MM-DD */
export function getTodayISO(): string {
  return toISODate(new Date());
}

/** Soma ou subtrai dias de uma data ISO YYYY-MM-DD */
export function addDaysISO(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Retorna o início da semana (segunda-feira) para uma data ISO */
export function getStartOfWeekISO(iso: string): string {
  const d = parseISODate(iso);
  const dayOfWeek = d.getDay(); // 0 = Dom, 1 = Seg...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  d.setDate(d.getDate() + diffToMonday);
  return toISODate(d);
}

export interface WeekDayItem {
  iso: string;
  weekdayShort: string;
  weekdayFull: string;
  dayNumber: string;
  monthShort: string;
  isToday: boolean;
  isPast: boolean;
}

/** Gera os 7 dias (Seg a Dom) da semana contendo a data de referência */
export function getWeekDays(referenceISO: string): WeekDayItem[] {
  const todayISO = getTodayISO();
  const mondayISO = getStartOfWeekISO(referenceISO);

  return Array.from({ length: 7 }, (_, index) => {
    const iso = addDaysISO(mondayISO, index);
    const date = parseISODate(iso);
    return {
      iso,
      weekdayShort: WEEKDAYS_SHORT[date.getDay()],
      weekdayFull: WEEKDAYS_FULL[date.getDay()],
      dayNumber: String(date.getDate()).padStart(2, '0'),
      monthShort: MONTHS_SHORT[date.getMonth()],
      isToday: iso === todayISO,
      isPast: iso < todayISO,
    };
  });
}

/** Formata uma data ISO como DD/MM/YYYY */
export function formatDateBR(iso: string): string {
  const d = parseISODate(iso);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

/** Formata data curta amigável, ex: "05 dez" */
export function formatShortDate(iso: string): string {
  const d = parseISODate(iso);
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS_SHORT[d.getMonth()]}`;
}

/** Formata intervalo da semana, ex: "30 nov – 06 dez 2026" */
export function formatWeekRange(referenceISO: string): string {
  const days = getWeekDays(referenceISO);
  const first = parseISODate(days[0].iso);
  const last = parseISODate(days[6].iso);
  const startStr = `${String(first.getDate()).padStart(2, '0')} ${MONTHS_SHORT[first.getMonth()]}`;
  const endStr = `${String(last.getDate()).padStart(2, '0')} ${MONTHS_SHORT[last.getMonth()]} ${last.getFullYear()}`;
  return `${startStr} – ${endStr}`;
}

/** Formata título extenso de um dia, ex: "Sábado, 05 de Dezembro" */
export function formatFullDayTitle(iso: string): string {
  const d = parseISODate(iso);
  return `${WEEKDAYS_FULL[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')} de ${MONTHS_FULL[d.getMonth()]}`;
}

/** Retorna rótulo contextual da data da tarefa (Hoje, Amanhã, Ontem, Atrasada ou dia da semana) */
export function getRelativeDateLabel(
  iso: string,
  isDone: boolean
): { text: string; isOverdue: boolean; isToday: boolean } {
  const todayISO = getTodayISO();
  const tomorrowISO = addDaysISO(todayISO, 1);
  const yesterdayISO = addDaysISO(todayISO, -1);

  if (iso === todayISO) {
    return { text: `Hoje, ${formatShortDate(iso)}`, isOverdue: false, isToday: true };
  }
  if (iso === tomorrowISO) {
    return { text: `Amanhã, ${formatShortDate(iso)}`, isOverdue: false, isToday: false };
  }
  if (iso === yesterdayISO) {
    return {
      text: isDone ? `Ontem, ${formatShortDate(iso)}` : `Atrasada (${formatShortDate(iso)})`,
      isOverdue: !isDone,
      isToday: false,
    };
  }
  if (iso < todayISO) {
    return {
      text: isDone ? formatDateBR(iso) : `Atrasada (${formatShortDate(iso)})`,
      isOverdue: !isDone,
      isToday: false,
    };
  }

  const d = parseISODate(iso);
  return {
    text: `${WEEKDAYS_SHORT[d.getDay()]}, ${formatShortDate(iso)}`,
    isOverdue: false,
    isToday: false,
  };
}

/** Retorna matriz de dias para o mini calendário mensal (iniciando na segunda-feira) */
export interface MiniCalendarCell {
  iso: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export function getMonthCalendarGrid(year: number, monthIndex: number): MiniCalendarCell[] {
  const todayISO = getTodayISO();
  const firstDayOfMonth = new Date(year, monthIndex, 1, 12, 0, 0);
  const firstWeekday = firstDayOfMonth.getDay(); // 0=Dom..6=Sáb
  const offsetToMonday = firstWeekday === 0 ? 6 : firstWeekday - 1;

  const gridStart = new Date(year, monthIndex, 1 - offsetToMonday, 12, 0, 0);

  return Array.from({ length: 42 }, (_, idx) => {
    const cellDate = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + idx,
      12,
      0,
      0
    );
    const iso = toISODate(cellDate);
    return {
      iso,
      dayNumber: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex,
      isToday: iso === todayISO,
    };
  });
}

/** Retorna nome completo do mês e ano, ex: "Dezembro 2026" */
export function formatMonthYear(year: number, monthIndex: number): string {
  return `${MONTHS_FULL[monthIndex]} ${year}`;
}

/** Formata timestamp ISO de comentário em formato curto pt-BR, ex: "05 dez 09:42" */
export function formatCommentTimestamp(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = MONTHS_SHORT[date.getMonth()];
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${hours}:${minutes}`;
}
