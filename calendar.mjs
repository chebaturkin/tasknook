const dayLong = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long' });
const dayShort = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short' });
const dayWithYear = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', year: 'numeric' });
const weekday = new Intl.DateTimeFormat('ru', { weekday: 'short' });
const year = new Intl.DateTimeFormat('ru', { year: 'numeric' });

export function dateKey(date) {
  const values = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  return values.map((value, index) => String(value).padStart(index === 0 ? 4 : 2, '0')).join('-');
}

export function fromDateKey(key) {
  return new Date(key + 'T12:00:00');
}

export function plusDays(date, days) {
  const result = new Date(date);
  result.setHours(12, 0, 0, 0);
  result.setDate(result.getDate() + days);
  return result;
}

export function startOfWeek(date) {
  return plusDays(date, -((date.getDay() + 6) % 7));
}

export function formatDay(date, short = false) {
  if (short && date.getFullYear() !== new Date().getFullYear()) return dayWithYear.format(date);
  return (short ? dayShort : dayLong).format(date);
}

export function formatWeekday(date) {
  return weekday.format(date);
}

export function formatWeek(start) {
  const end = plusDays(start, 6);
  const label = start.getMonth() === end.getMonth()
    ? start.getDate() + '–' + formatDay(end)
    : formatDay(start) + ' – ' + formatDay(end);
  return start.getFullYear() === new Date().getFullYear() ? label : label + ', ' + year.format(end);
}
