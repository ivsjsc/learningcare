export interface ScheduleSlot {
  weekdays: number[];
  startTime?: string;
  endTime?: string;
  room?: string;
  note?: string;
}

export const VIETNAMESE_DAYS: Record<number, string> = {
  1: 'Thứ 2', 2: 'Thứ 3', 3: 'Thứ 4', 4: 'Thứ 5',
  5: 'Thứ 6', 6: 'Thứ 7', 7: 'CN',
};

export const SHORT_DAYS: Record<number, string> = {
  1: 'T2', 2: 'T3', 3: 'T4', 4: 'T5', 5: 'T6', 6: 'T7', 7: 'CN',
};

export function parseScheduleDetails(raw: string | null | unknown): ScheduleSlot[] | null {
  if (!raw) return null;
  // Handle array input (Firestore may deserialize JSON arrays as actual arrays)
  if (Array.isArray(raw)) {
    if (raw.length === 0 || !raw[0]?.weekdays) return null;
    return raw as ScheduleSlot[];
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    if (arr.length === 0 || !arr[0]?.weekdays) return null;
    return arr as ScheduleSlot[];
  } catch {
    return null;
  }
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
