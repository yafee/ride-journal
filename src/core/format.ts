const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export function formatDistance(km: number): string {
  return km.toFixed(1);
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatSpeed(kmh: number | null): string {
  return kmh === null ? '—' : kmh.toFixed(1);
}

export function formatAscent(meters: number | null): string {
  return meters === null ? '—' : Math.round(meters).toLocaleString('en-US');
}

/** 按本地时区输出 YYYY.MM.DD */
export function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}.${m}.${d}`;
}

/** 解析 YYYY.MM.DD 或 YYYY-MM-DD；格式不对或日期不存在时返回 null */
export function parseDateText(text: string): Date | null {
  const m = /^(\d{4})[.\-](\d{1,2})[.\-](\d{1,2})$/.exec(text.trim());
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (date.getFullYear() !== Number(m[1]) || date.getMonth() !== Number(m[2]) - 1 || date.getDate() !== Number(m[3])) {
    return null;
  }
  return date;
}

export function weekdayAbbr(dateText: string): string | null {
  const date = parseDateText(dateText);
  return date ? WEEKDAYS[date.getDay()] : null;
}
