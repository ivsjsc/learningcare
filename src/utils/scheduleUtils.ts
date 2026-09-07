export interface ScheduleSlot {
  weekdays: number[];
  startTime?: string;
  endTime?: string;
  room?: string;
  note?: string;
}

// CenterCare canonical contract: 1=CN, 2=T2, 3=T3, 4=T4, 5=T5, 6=T6, 7=T7.
export const VIETNAMESE_DAYS: Record<number, string> = {
  1: 'CN', 2: 'Thứ 2', 3: 'Thứ 3', 4: 'Thứ 4',
  5: 'Thứ 5', 6: 'Thứ 6', 7: 'Thứ 7',
};

export const SHORT_DAYS: Record<number, string> = {
  1: 'CN', 2: 'T2', 3: 'T3', 4: 'T4', 5: 'T5', 6: 'T6', 7: 'T7',
};

export function parseScheduleDetails(raw: string | null | unknown): ScheduleSlot[] | null {
  if (!raw) return null;

  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) return null;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }

  const candidate = Array.isArray(parsed)
    ? parsed
    : (parsed && typeof parsed === 'object' && Array.isArray((parsed as any).slots))
      ? (parsed as any).slots
      : [parsed];

  const slots = candidate
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      weekdays: Array.isArray(item.weekdays)
        ? [...new Set(item.weekdays
            .map((day) => Number(day))
            .filter((day) => Number.isInteger(day) && day >= 1 && day <= 7))]
            .sort((a, b) => a - b)
        : [],
      startTime: item.startTime ? String(item.startTime) : undefined,
      endTime: item.endTime ? String(item.endTime) : undefined,
      room: item.room ? String(item.room) : undefined,
      note: item.note ? String(item.note) : undefined,
    }))
    .filter((slot) => slot.weekdays.length > 0 && Boolean(slot.startTime));

  return slots.length > 0 ? slots : null;
}

export function formatTime(time?: string): string {
  if (!time) return '';
  if (/^\d{1,2}:\d{2}$/.test(time)) return time;
  return time;
}

// Returns true only if endTime is logically after startTime on the same day
export function isEndTimeValid(startTime: string, endTime: string): boolean {
  if (!startTime || !endTime) return false;
  return endTime > startTime;
}

export function formatScheduleSummary(slots: ScheduleSlot[]): string {
  return slots
    .map((slot) => {
      const days = [...slot.weekdays]
        .sort((a, b) => a - b)
        .map((d) => VIETNAMESE_DAYS[d] || `Ngày ${d}`)
        .join(', ');

      const st = slot.startTime;
      const et = slot.endTime;

      if (!st) return days;

      const startStr = formatTime(st);
      if (!et || !isEndTimeValid(st, et)) {
        return `${days} · ${startStr} · chưa rõ giờ kết thúc`;
      }
      return `${days} · ${startStr} – ${formatTime(et)}`;
    })
    .join(' | ');
}

/**
 * Parse raw scheduleDetails (JSON string or array) and return a human-readable label.
 * Returns null if the input is empty/unparseable.
 */
export function formatScheduleLabel(raw: string | null | unknown): string | null {
  if (!raw) return null;
  const slots = parseScheduleDetails(raw);
  if (!slots) return null; // Never return raw JSON — caller should show empty state
  return formatScheduleSummary(slots);
}
