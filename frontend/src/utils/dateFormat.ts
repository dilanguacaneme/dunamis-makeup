export const COLOMBIA_TIME_ZONE = 'America/Bogota';

export interface FormattedFecha {
  dateLabel: string;
  timeLabel: string | null;
  fullLabel: string;
}

interface ParsedFecha {
  date: Date;
  hasTime: boolean;
}

function parseFechaColombia(raw?: string | null): ParsedFecha | null {
  if (!raw || !raw.trim()) {
    return null;
  }

  const trimmed = raw.trim();

  // Fecha histórica sin hora ("YYYY-MM-DD"): fijar mediodía UTC para evitar corrimiento de día en -05:00
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    return Number.isNaN(date.getTime()) ? null : { date, hasTime: false };
  }

  // Fecha/hora ISO o "YYYY-MM-DD HH:mm(:ss)"
  const normalized = trimmed.includes(' ') && !trimmed.includes('T')
    ? trimmed.replace(' ', 'T')
    : trimmed;

  const hasExplicitOffset = /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized);
  const isoCandidate = hasExplicitOffset ? normalized : `${normalized}-05:00`;
  const parsed = new Date(isoCandidate);

  if (Number.isNaN(parsed.getTime())) {
    const fallback = new Date(trimmed);
    return Number.isNaN(fallback.getTime()) ? null : { date: fallback, hasTime: true };
  }

  return { date: parsed, hasTime: true };
}

function cleanSpaces(text: string): string {
  return text.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function formatFechaParts(raw?: string | null, emptyFallback = '—'): FormattedFecha {
  const parsed = parseFechaColombia(raw);
  if (!parsed) {
    const fallback = raw?.trim() || emptyFallback;
    return { dateLabel: fallback, timeLabel: null, fullLabel: fallback };
  }

  const dateParts = new Intl.DateTimeFormat('es-CO', {
    timeZone: COLOMBIA_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).formatToParts(parsed.date);

  const day = dateParts.find((p) => p.type === 'day')?.value ?? '';
  const rawMonth = dateParts.find((p) => p.type === 'month')?.value ?? '';
  const month = rawMonth.replace(/\.$/, '').toLowerCase();
  const year = dateParts.find((p) => p.type === 'year')?.value ?? '';
  const dateLabel = cleanSpaces(`${day} ${month} ${year}`);

  if (!parsed.hasTime) {
    return { dateLabel, timeLabel: null, fullLabel: dateLabel };
  }

  const timeParts = new Intl.DateTimeFormat('es-CO', {
    timeZone: COLOMBIA_TIME_ZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(parsed.date);

  const hour = timeParts.find((p) => p.type === 'hour')?.value ?? '';
  const minute = timeParts.find((p) => p.type === 'minute')?.value ?? '';
  const dayPeriod = timeParts.find((p) => p.type === 'dayPeriod')?.value ?? '';
  const timeLabel = cleanSpaces(`${hour}:${minute} ${dayPeriod}`);

  return {
    dateLabel,
    timeLabel,
    fullLabel: `${dateLabel} · ${timeLabel}`,
  };
}

export function getColombiaDateKey(raw?: string | null): string {
  const parsed = parseFechaColombia(raw);
  if (!parsed) {
    return '';
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: COLOMBIA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsed.date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '';
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  return year && month && day ? `${year}-${month}-${day}` : '';
}

export function getColombiaMonthKey(raw?: string | null): string {
  const dateKey = getColombiaDateKey(raw);
  return dateKey.length >= 7 ? dateKey.slice(0, 7) : '';
}
