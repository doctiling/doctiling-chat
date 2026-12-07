import { describe, expect, it } from 'vitest';
import { describeCron } from '../../src/lib/cron-text';

// QA 2026-12-07 (C9): the jobs list showed "0 8 * * 1" to the person.
describe('describeCron', () => {
  it('reads a weekly schedule in words, in both languages', () => {
    expect(describeCron('0 8 * * 1', 'es')).toBe('cada lunes a las 8:00');
    expect(describeCron('0 8 * * 1', 'en')).toBe('every Monday at 8:00');
  });

  it('reads daily, weekdays, several days, monthly and interval schedules', () => {
    expect(describeCron('30 17 * * *', 'es')).toBe('todos los días a las 17:30');
    expect(describeCron('0 9 * * 1-5', 'es')).toBe('de lunes a viernes, a las 9:00');
    expect(describeCron('5 7 * * 1,3,5', 'es')).toBe('cada lunes, miércoles y viernes a las 7:05');
    expect(describeCron('0 6 1 * *', 'es')).toBe('el día 1 de cada mes a las 6:00');
    expect(describeCron('*/15 * * * *', 'es')).toBe('cada 15 minutos');
    expect(describeCron('0 * * * *', 'en')).toBe('every hour, at minute 0');
    expect(describeCron('0 0 * * 7', 'es')).toBe('cada domingo a las 0:00');
  });

  it('answers null for what it does not put in words, so the expression shows as it is', () => {
    expect(describeCron('0 8 1 1 *', 'es')).toBeNull();
    expect(describeCron('0 8-10 * * *', 'es')).toBeNull();
    expect(describeCron('not a cron', 'es')).toBeNull();
    expect(describeCron('0 8 * * 9', 'es')).toBeNull();
  });
});
