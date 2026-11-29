import { describe, expect, it } from 'vitest';
import { daysBetween, formatDate, formatDateTime, localDate } from './dates';

describe('localDate', () => {
  it('uses the local calendar date with leading zeros', () => {
    expect(localDate(new Date(2026, 10, 15, 23, 59))).toBe('2026-11-15');
    expect(localDate(new Date(2027, 0, 5, 0, 1))).toBe('2027-01-05');
  });
});

describe('formatDate', () => {
  it('writes a date the Polish way, and leaves anything else as it is', () => {
    expect(formatDate('2026-11-20')).toBe('20.11.2026');
    expect(formatDate('2027-01-05')).toBe('05.01.2027');
    expect(formatDate('')).toBe('');
    expect(formatDate('soon')).toBe('soon');
  });

  it('writes a date and time in local time', () => {
    expect(formatDateTime(new Date(2026, 10, 20, 9, 5))).toBe('20.11.2026 09:05');
  });
});

describe('daysBetween', () => {
  it('counts calendar days, across months, years and the clock change', () => {
    expect(daysBetween('2026-11-20', '2026-11-29')).toBe(9);
    expect(daysBetween('2026-10-12', '2026-11-29')).toBe(48);
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2); // the clock goes back on 25.10
    expect(daysBetween('2026-11-29', '2026-11-20')).toBe(-9);
    expect(daysBetween('2026-11-29', '2026-11-29')).toBe(0);
  });
});
