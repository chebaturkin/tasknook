import assert from 'node:assert/strict';
import test from 'node:test';
import { clampCalendarDate, dateKey, formatWeek, fromDateKey, plusDays, startOfWeek } from '../src/js/calendar.mjs';

test('calendar weeks start on Monday and cross year boundaries', () => {
  const start = startOfWeek(fromDateKey('2026-01-01'));
  assert.equal(dateKey(start), '2025-12-29');
  assert.equal(dateKey(plusDays(start, 6)), '2026-01-04');
  assert.equal(dateKey(plusDays(start, 7)), '2026-01-05');
});

test('calendar navigation stays within the four-digit years supported by the form', () => {
  const first = fromDateKey('0001-01-01');
  const last = fromDateKey('9999-12-31');
  assert.equal(dateKey(clampCalendarDate(plusDays(first, -7))), '0001-01-01');
  assert.equal(dateKey(clampCalendarDate(plusDays(last, 7))), '9999-12-31');
  assert.match(formatWeek(startOfWeek(last)), /31 декабря, 9999/);
});
