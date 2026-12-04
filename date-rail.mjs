import {
  clampCalendarDate, dateKey, formatDay, formatWeek, formatWeekday, fromDateKey, plusDays,
  startOfWeek, FIRST_DATE, LAST_DATE,
} from './calendar.mjs';
import { animatePanelEntry } from './disclosures.mjs';

const DAYS_EACH_SIDE = 21;
const EDGE_BUFFER = 5;

export function createDateRail({ viewport, track, selector, template, title, previous, next, reducedMotion, onSelect, countLabel }) {
  const today = dateKey(new Date());
  const currentYear = fromDateKey(today).getFullYear();
  let centerKey = today;
  let browseTarget = '';
  let selected = '';
  let planned = new Map();
  let buttons = [];
  let byDate = new Map();
  let scrollFrame;
  let tabStop;
  let edgeTimer;

  function rebuild(around) {
    const center = fromDateKey(around);
    const start = clampCalendarDate(plusDays(center, -DAYS_EACH_SIDE));
    const end = clampCalendarDate(plusDays(center, DAYS_EACH_SIDE));
    buttons = [];
    byDate = new Map();
    for (let date = start; date <= end; date = plusDays(date, 1)) {
      const key = dateKey(date);
      const button = template.content.firstElementChild.cloneNode(true);
      button.dataset.date = key;
      button.dataset.label = formatDay(date, date.getFullYear() !== currentYear);
      button.querySelector('.calendar-day__weekday').textContent = formatWeekday(date);
      button.querySelector('.calendar-day__number').textContent = String(date.getDate()).padStart(2, '0');
      if (key === today) button.setAttribute('aria-current', 'date');
      buttons.push(button);
      byDate.set(key, button);
    }

    selector.classList.add('calendar__selector--reset');
    track.replaceChildren(selector, ...buttons);
    updateButtons();
    centerOn(byDate.get(around), 'instant');
    setCenter(around);
    requestAnimationFrame(() => selector.classList.remove('calendar__selector--reset'));
  }

  function centerOn(button, behavior) {
    const left = button.offsetLeft + (button.offsetWidth - viewport.clientWidth) / 2;
    viewport.scrollTo({ left, behavior });
  }

  function setCenter(key) {
    const changed = key !== centerKey;
    centerKey = key;
    const weekLabel = formatWeek(startOfWeek(fromDateKey(key)));
    if (title.textContent !== weekLabel) {
      title.textContent = weekLabel;
      if (changed) animatePanelEntry(title, reducedMotion, { offset: '0.18rem' });
    }
    updateTabStop();
  }

  function updateTabStop() {
    const focused = document.activeElement?.closest('.calendar-day');
    const stop = track.contains(focused) ? focused : byDate.get(centerKey);
    if (stop === tabStop) return;
    if (tabStop) tabStop.tabIndex = -1;
    if (stop) stop.tabIndex = 0;
    tabStop = stop;
  }

  function positionSelector() {
    const active = byDate.get(selected);
    if (active) {
      selector.style.setProperty('--day-x', active.offsetLeft + 'px');
      selector.style.width = active.offsetWidth + 'px';
    }
    selector.classList.toggle('is-visible', Boolean(active));
  }

  function updateButtons() {
    for (const button of buttons) {
      const key = button.dataset.date;
      const count = planned.get(key) ?? 0;
      button.classList.toggle('has-tasks', count > 0);
      button.setAttribute('aria-pressed', String(key === selected));
      button.setAttribute('aria-label', button.dataset.label + ', ' + countLabel(count));
    }
    updateTabStop();
    positionSelector();
  }

  function update(key, counts) {
    selected = key;
    planned = counts;
    updateButtons();
  }

  function showDay(key, { focus = false, instant = false } = {}) {
    const position = buttons.indexOf(byDate.get(key));
    if (position < 0 || canExtend(position)) rebuild(key);
    const button = byDate.get(key);
    if (focus) {
      button.focus({ preventScroll: true });
      updateTabStop();
    }
    centerOn(button, instant || reducedMotion.matches ? 'instant' : 'smooth');
  }

  function centerIndex() {
    const step = buttons[1].offsetLeft - buttons[0].offsetLeft;
    const midpoint = viewport.scrollLeft + viewport.clientWidth / 2;
    return Math.max(0, Math.min(buttons.length - 1, Math.round(
      (midpoint - buttons[0].offsetLeft - buttons[0].offsetWidth / 2) / step,
    )));
  }

  function browse(days) {
    browseTarget = moveDate(browseTarget || centerKey, days);
    showDay(browseTarget);
  }

  function moveDate(key, days) {
    return dateKey(clampCalendarDate(plusDays(fromDateKey(key), days)));
  }

  function canExtend(position) {
    return (position < EDGE_BUFFER && buttons[0].dataset.date !== FIRST_DATE) ||
      (position >= buttons.length - EDGE_BUFFER && buttons.at(-1).dataset.date !== LAST_DATE);
  }

  previous.addEventListener('click', () => browse(-7));
  next.addEventListener('click', () => browse(7));

  viewport.addEventListener('scroll', () => {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = requestAnimationFrame(() => setCenter(buttons[centerIndex()].dataset.date));
    settleAfterScroll();
  }, { passive: true });

  function settleAfterScroll() {
    clearTimeout(edgeTimer);
    edgeTimer = setTimeout(() => {
      browseTarget = '';
      const position = centerIndex();
      if (canExtend(position)) {
        const focused = document.activeElement?.closest('.calendar-day');
        const focusedKey = track.contains(focused) ? focused.dataset.date : '';
        const key = buttons[position].dataset.date;
        rebuild(key);
        if (focusedKey) {
          (byDate.get(focusedKey) ?? byDate.get(key)).focus({ preventScroll: true });
          updateTabStop();
        }
      }
    }, 190);
  }

  track.addEventListener('click', (event) => {
    const button = event.target.closest('.calendar-day');
    if (!button) return;
    browseTarget = '';
    onSelect(button.dataset.date);
  });

  track.addEventListener('keydown', (event) => {
    const button = event.target.closest('.calendar-day');
    const move = { ArrowLeft: -1, ArrowRight: 1, PageUp: -7, PageDown: 7 }[event.key];
    if (!button || !move) return;

    event.preventDefault();
    browseTarget = '';
    showDay(moveDate(button.dataset.date, move), { focus: true });
  });

  rebuild(today);
  new ResizeObserver(() => {
    centerOn(byDate.get(centerKey), 'instant');
    positionSelector();
  }).observe(viewport);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) centerOn(byDate.get(browseTarget || selected) ?? byDate.get(centerKey), 'instant');
  });

  return { update, showDay, get centered() { return centerKey; } };
}
