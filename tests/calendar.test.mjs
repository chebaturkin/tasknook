import assert from 'node:assert/strict';
import test from 'node:test';
import { dateKey, fromDateKey, plusDays, startOfWeek } from '../calendar.mjs';

test('calendar weeks start on Monday and cross year boundaries', () => {
  const start = startOfWeek(fromDateKey('2026-01-01'));
  assert.equal(dateKey(start), '2025-12-29');
  assert.equal(dateKey(plusDays(start, 6)), '2026-01-04');
  assert.equal(dateKey(plusDays(start, 7)), '2026-01-05');
});
