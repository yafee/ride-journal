import { describe, expect, it } from 'vitest';
import { formatAscent, formatDate, formatDistance, formatDuration, formatSpeed, parseDateText, weekdayAbbr } from '../src/core/format';

describe('format', () => {
  it('数字格式', () => {
    expect(formatDistance(86.4)).toBe('86.4');
    expect(formatDuration(9667)).toBe('2:41:07');
    expect(formatDuration(59)).toBe('0:00:59');
    expect(formatSpeed(32.17)).toBe('32.2');
    expect(formatAscent(1024)).toBe('1,024');
    expect(formatAscent(633.4)).toBe('633');
  });

  it('缺失值显示 —', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatSpeed(null)).toBe('—');
    expect(formatAscent(null)).toBe('—');
  });

  it('日期按本地时区', () => {
    expect(formatDate(new Date(2026, 11, 5, 10, 0, 24))).toBe('2026.12.05');
    expect(weekdayAbbr('2026.12.05')).toBe('SAT');
    expect(weekdayAbbr('2026-12-06')).toBe('SUN');
    expect(weekdayAbbr('2026.02.30')).toBeNull();
    expect(weekdayAbbr('昨天')).toBeNull();
    expect(parseDateText('2026.12.05')?.getDate()).toBe(5);
  });
});
