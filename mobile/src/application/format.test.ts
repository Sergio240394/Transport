import { describe, expect, it } from 'vitest';
import { formatAutonomy, fuelTone, timeAgo } from './format';

describe('formatAutonomy', () => {
  it('formats sub-hour values in minutes', () => {
    expect(formatAutonomy(0.5)).toBe('30 min');
    expect(formatAutonomy(0.001)).toBe('1 min');
  });
  it('formats hours with minutes', () => {
    expect(formatAutonomy(1.25)).toBe('1 h 15 min');
    expect(formatAutonomy(2.999)).toBe('3 h');
  });
  it('rounds large values', () => {
    expect(formatAutonomy(24.4)).toBe('24 h');
  });
  it('handles missing values', () => {
    expect(formatAutonomy(undefined)).toBe('—');
    expect(formatAutonomy(Infinity)).toBe('—');
  });
});

describe('timeAgo', () => {
  const now = Date.parse('2025-01-01T12:00:00Z');
  it('is relative', () => {
    expect(timeAgo('2025-01-01T11:59:58Z', now)).toBe('ahora mismo');
    expect(timeAgo('2025-01-01T11:59:30Z', now)).toBe('hace 30 s');
    expect(timeAgo('2025-01-01T11:55:00Z', now)).toBe('hace 5 min');
    expect(timeAgo('2025-01-01T09:00:00Z', now)).toBe('hace 3 h');
  });
});

describe('fuelTone', () => {
  it('maps thresholds', () => {
    expect(fuelTone(80)).toBe('ok');
    expect(fuelTone(30)).toBe('warn');
    expect(fuelTone(10)).toBe('bad');
  });
});
