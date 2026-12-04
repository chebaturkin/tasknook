import { animatePanelEntry, bindDialogDismissal, createPanelDisclosure, resizePanel } from './disclosures.mjs';
import { FIRST_DATE, clampCalendarDate, dateKey, fromDateKey, plusDays, startOfWeek } from './calendar.mjs';

const monthName = new Intl.DateTimeFormat('ru', { month: 'long' });
const shortDate = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short' });
const datedYear = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', year: 'numeric' });
const fullDate = new Intl.DateTimeFormat('ru', { dateStyle: 'full' });
const weekDays = [
  ['Пн', 'Понедельник'], ['Вт', 'Вторник'], ['Ср', 'Среда'], ['Чт', 'Четверг'],
  ['Пт', 'Пятница'], ['Сб', 'Суббота'], ['Вс', 'Воскресенье'],
];
const titleByField = { date: 'Дата', time: 'Время' };
const limits = { hours: 23, minutes: 59 };
const pad = (value) => String(value).padStart(2, '0');

export function createPlanPickers({ reducedMotion = matchMedia('(prefers-reduced-motion: reduce)'), onDialogChange = () => {} } = {}) {
  const dialog = createDialog();
  const dismiss = bindDialogDismissal(dialog, reducedMotion);
  const heading = dialog.querySelector('h2');
  const monthLabel = dialog.querySelector('#planner-picker-month');
  const calendar = dialog.querySelector('[data-picker-calendar]');
  const grid = dialog.querySelector('table');
  const gridBody = grid.tBodies[0];
  const clock = dialog.querySelector('[data-picker-clock]');
  const hours = clock.querySelector('#planner-hours');
  const minutes = clock.querySelector('#planner-minutes');
  const clockError = clock.querySelector('[data-picker-error]');
  const errorDisclosure = createPanelDisclosure(clockError, { reducedMotion });
  const liveTime = clock.querySelector('[role=status]');
  const previous = dialog.querySelector('[data-picker-previous]');
  const next = dialog.querySelector('[data-picker-next]');
  const todayButton = dialog.querySelector('[data-picker-today]');
  const reset = dialog.querySelector('[data-picker-reset]');
  const confirm = dialog.querySelector('[data-picker-confirm]');
  let activeTrigger;
  let field;
  let cursor;

  function sync(form) {
    const dateField = form.elements.namedItem('date');
    for (const trigger of form.querySelectorAll('[data-plan-picker]')) {
      const name = trigger.dataset.planPicker;
      const value = form.elements.namedItem(name).value;
      const formatted = name === 'date' && value ? formatDate(value) : value;
      trigger.querySelector('[data-picker-value]').textContent = formatted || 'Выбрать';
      trigger.dataset.valued = String(Boolean(formatted));
      trigger.setAttribute('aria-label', titleByField[name] + ', ' + (formatted || 'выбрать'));
      if (name === 'time') trigger.disabled = !dateField?.value;
    }
  }

  function open(trigger) {
    activeTrigger = trigger;
    const name = trigger.dataset.planPicker;
    field = trigger.form.elements.namedItem(name);
    const date = name === 'date';
    heading.textContent = titleByField[name];
    dialog.dataset.mode = name;
    calendar.hidden = !date;
    clock.hidden = date;
    todayButton.hidden = !date;
    confirm.hidden = date;
    reset.textContent = date ? 'Без даты' : 'Без времени';
    reset.hidden = !field.value;

    if (date) {
      cursor = field.value ? fromDateKey(field.value) : new Date();
      renderCalendar();
    } else {
      const now = new Date();
      const current = field.value || pad(now.getHours()) + ':' + pad(now.getMinutes());
      [hours.value, minutes.value] = current.split(':');
      syncTimeInput(hours);
      syncTimeInput(minutes);
      clockError.textContent = '';
      clearTimeError({ animate: false });
      liveTime.textContent = '';
    }

    dialog.showModal();
    if (date) focusDay();
    else heading.focus({ preventScroll: true });
    onDialogChange(true);
  }

  function commit(value) {
    if (dialog.hasAttribute('data-closing')) return;
    if (field.value !== value) {
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      sync(activeTrigger.form);
    }
    dismiss();
  }

  function renderCalendar() {
    const today = dateKey(new Date());
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const focused = dateKey(cursor);
    const first = plusDays(cursor, 1 - cursor.getDate());
    const start = startOfWeek(first);
    monthLabel.textContent = monthName.format(cursor) + ' ' + year;
    previous.disabled = dateKey(first) === FIRST_DATE;
    next.disabled = year === 9999 && month === 11;

    const rows = [];
    for (let week = 0; week < 6; week += 1) {
      const weekStart = plusDays(start, week * 7);
      if (weekStart > first && weekStart.getMonth() !== month) break;
      const row = document.createElement('tr');
      for (let day = 0; day < 7; day += 1) {
        const date = plusDays(weekStart, day);
        const cell = row.insertCell();
        const dayYear = date.getFullYear();
        if (dayYear < 1 || dayYear > 9999) continue;

        const key = dateKey(date);
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.pickerDate = key;
        button.tabIndex = key === focused ? 0 : -1;
        button.textContent = date.getDate();
        button.setAttribute('aria-label', fullDate.format(date));
        if (date.getMonth() !== month) button.classList.add('planner-picker__outside');
        if (key === today) button.setAttribute('aria-current', 'date');
        if (key === field.value) cell.setAttribute('aria-selected', 'true');
        cell.append(button);
      }
      rows.push(row);
    }
    gridBody.replaceChildren(...rows);
  }

  function focusDay() {
    gridBody.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
  }

  function moveCursor(date, keepButton) {
    const monthChanged = cursor.getMonth() !== date.getMonth() || cursor.getFullYear() !== date.getFullYear();
    cursor = date;
    if (monthChanged) {
      resizePanel(calendar, renderCalendar, reducedMotion);
      animatePanelEntry(monthLabel, reducedMotion, { offset: '0.14rem' });
      animatePanelEntry(gridBody, reducedMotion, { offset: '0.22rem' });
    } else {
      gridBody.querySelector('[tabindex="0"]').tabIndex = -1;
      gridBody.querySelector('[data-picker-date="' + dateKey(date) + '"]').tabIndex = 0;
    }
    if (!keepButton) focusDay();
    if (keepButton?.disabled) (keepButton === previous ? next : previous).focus();
  }

  function saveTime() {
    const invalid = [hours, minutes].find((input) => readNumber(input) === null);
    if (invalid) {
      const hour = invalid === hours;
      clockError.textContent = hour ? 'Укажи часы от 0 до 23.' : 'Укажи минуты от 0 до 59.';
      invalid.setAttribute('aria-describedby', clockError.id);
      errorDisclosure.setOpen(true);
      invalid.focus();
      return;
    }
    commit(pad(readNumber(hours)) + ':' + pad(readNumber(minutes)));
  }

  function clearTimeError(options) {
    for (const input of [hours, minutes]) input.removeAttribute('aria-describedby');
    errorDisclosure.setOpen(false, options);
  }

  function stepTime(input, offset) {
    const range = limits[input.name] + 1;
    input.value = pad(((readNumber(input) ?? 0) + offset + range) % range);
    syncTimeInput(input);
    clearTimeError();
    animatePanelEntry(input, reducedMotion, { duration: 115, offset: '0.1rem' });
    liveTime.textContent = hours.value + ':' + minutes.value;
  }

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-plan-picker]');
    if (trigger?.form && !trigger.disabled && !dialog.open) open(trigger);
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    const trigger = activeTrigger;
    activeTrigger = null;
    field = null;
    onDialogChange(false);
    trigger?.focus({ preventScroll: true });
  });
  dialog.querySelector('[data-picker-close]').addEventListener('click', dismiss);
  todayButton.addEventListener('click', () => commit(dateKey(new Date())));
  reset.addEventListener('click', () => commit(''));
  confirm.addEventListener('click', saveTime);
  previous.addEventListener('click', () => moveCursor(offsetMonth(cursor, -1), previous));
  next.addEventListener('click', () => moveCursor(offsetMonth(cursor, 1), next));
  gridBody.addEventListener('click', (event) => {
    const day = event.target.closest('[data-picker-date]');
    if (day) commit(day.dataset.pickerDate);
  });
  gridBody.addEventListener('keydown', (event) => {
    if (!event.target.matches('[data-picker-date]')) return;
    const move = calendarMove(cursor, event.key, event.shiftKey);
    if (!move) return;
    event.preventDefault();
    moveCursor(clampCalendarDate(move));
  });
  clock.addEventListener('click', (event) => {
    const step = event.target.closest('[data-clock-step]');
    if (step) stepTime(step.dataset.clockPart === 'hours' ? hours : minutes, Number(step.dataset.clockStep));
  });
  clock.addEventListener('input', (event) => {
    syncTimeInput(event.target);
    clearTimeError();
  });
  clock.addEventListener('keydown', (event) => {
    if (!event.target.matches('input') || event.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      saveTime();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      stepTime(event.target, event.key === 'ArrowUp' ? 1 : -1);
    }
  });

  return { sync };
}

function calendarMove(date, key, shift) {
  switch (key) {
    case 'ArrowLeft': return plusDays(date, -1);
    case 'ArrowRight': return plusDays(date, 1);
    case 'ArrowUp': return plusDays(date, -7);
    case 'ArrowDown': return plusDays(date, 7);
    case 'Home': return startOfWeek(date);
    case 'End': return plusDays(startOfWeek(date), 6);
    case 'PageUp': return offsetMonth(date, shift ? -12 : -1);
    case 'PageDown': return offsetMonth(date, shift ? 12 : 1);
    default: return null;
  }
}

function offsetMonth(date, offset) {
  const to = plusDays(date, 1 - date.getDate());
  to.setMonth(to.getMonth() + offset);
  const month = to.getMonth();
  to.setDate(date.getDate());
  if (to.getMonth() !== month) to.setDate(0);
  return clampCalendarDate(to);
}

function formatDate(value) {
  const date = fromDateKey(value);
  const format = date.getFullYear() === new Date().getFullYear() ? shortDate : datedYear;
  return format.format(date);
}

function readNumber(input) {
  if (!/^\d{1,2}$/.test(input.value)) return null;
  const number = Number(input.value);
  return number <= limits[input.name] ? number : null;
}

function syncTimeInput(input) {
  const value = readNumber(input);
  if (value === null) input.removeAttribute('aria-valuenow');
  else input.setAttribute('aria-valuenow', String(value));
  input.setAttribute('aria-invalid', String(value === null));
}

function clockPart(name, label, singular) {
  return `<div class="planner-picker__part">
    <label for="planner-${name}">${label}</label>
    <button type="button" class="planner-picker__step" data-clock-part="${name}" data-clock-step="1" aria-label="Увеличить ${singular}">+</button>
    <input id="planner-${name}" name="${name}" type="text" inputmode="numeric" maxlength="2" autocomplete="off" role="spinbutton" aria-valuemin="0" aria-valuemax="${limits[name]}">
    <button type="button" class="planner-picker__step" data-clock-part="${name}" data-clock-step="-1" aria-label="Уменьшить ${singular}">−</button>
  </div>`;
}

function createDialog() {
  const dialog = document.createElement('dialog');
  dialog.id = 'planner-picker';
  dialog.className = 'planner-picker';
  dialog.setAttribute('aria-labelledby', 'planner-picker-title');
  dialog.innerHTML = `
    <header class="planner-picker__header">
      <h2 id="planner-picker-title" tabindex="-1" autofocus>Дата</h2>
      <button type="button" class="planner-picker__icon planner-picker__close" data-picker-close aria-label="Закрыть выбор"></button>
    </header>
    <section data-picker-calendar>
      <div class="planner-picker__month">
        <h3 id="planner-picker-month" aria-live="polite" aria-atomic="true"></h3>
        <button type="button" class="planner-picker__icon planner-picker__prev" data-picker-previous aria-label="Предыдущий месяц"></button>
        <button type="button" class="planner-picker__icon planner-picker__next" data-picker-next aria-label="Следующий месяц"></button>
      </div>
      <table class="planner-picker__grid" role="grid" aria-labelledby="planner-picker-month">
        <thead><tr>${weekDays.map(([short, full]) => `<th scope="col" abbr="${full}">${short}</th>`).join('')}</tr></thead>
        <tbody></tbody>
      </table>
    </section>
    <section data-picker-clock hidden>
      <div class="planner-picker__time">
        ${clockPart('hours', 'Часы', 'часы')}
        <span class="planner-picker__time-colon" aria-hidden="true">:</span>
        ${clockPart('minutes', 'Минуты', 'минуты')}
      </div>
      <p class="planner-picker__error" id="planner-picker-error" data-picker-error aria-live="polite" hidden></p>
      <span class="planner-picker__sr" role="status"></span>
    </section>
    <footer class="planner-picker__footer">
      <button type="button" class="planner-picker__reset" data-picker-reset>Без даты</button>
      <button type="button" class="planner-picker__action" data-picker-today>Сегодня</button>
      <button type="button" class="planner-picker__action" data-picker-confirm hidden>Готово</button>
    </footer>`;
  document.body.append(dialog);
  return dialog;
}
