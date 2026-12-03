import {
  addTask, deleteTask, editTask, loadTasks, removeSavedTask, restoreTask, saveNewTask,
  saveTaskDetails, saveTaskDone, selectTasks, setTaskDone, STORAGE_PREFIX,
} from './tasks.mjs';
import {
  dateKey, formatDay, formatWeek, formatWeekday, fromDateKey, plusDays, startOfWeek,
} from './calendar.mjs';

const form = document.querySelector('#task-form');
const input = document.querySelector('#task-title');
const planner = document.querySelector('#composer-plan');
const plannerLabel = document.querySelector('#composer-plan-label');
const list = document.querySelector('#task-list');
const taskTemplate = document.querySelector('#task-template');
const dayTemplate = document.querySelector('#day-template');
const summary = document.querySelector('#task-summary');
const doneCount = document.querySelector('#task-done');
const totalCount = document.querySelector('#task-total');
const progress = document.querySelector('#task-progress');
const empty = document.querySelector('#task-empty');
const emptyTitle = document.querySelector('#empty-title');
const emptyText = document.querySelector('#empty-text');
const exampleButton = document.querySelector('#show-example');
const announcement = document.querySelector('#task-announcement');
const storageAnnouncement = document.querySelector('#storage-announcement');
const storageMessage = document.querySelector('#storage-message');
const statusNav = document.querySelector('#status-nav');
const heading = document.querySelector('#view-heading');
const search = document.querySelector('#task-search');
const searchToggle = document.querySelector('#search-toggle');
const searchField = document.querySelector('#search-field');
const sort = document.querySelector('#task-sort');
const visibleCount = document.querySelector('#visible-count');
const weekRange = document.querySelector('#week-range');
const calendarDays = document.querySelector('#week-days');
const daySelector = document.querySelector('#day-selector');
const clearDay = document.querySelector('#clear-day');
const editDialog = document.querySelector('#edit-dialog');
const editForm = document.querySelector('#edit-form');
const undoToast = document.querySelector('#undo-toast');
const undoButton = document.querySelector('#undo-delete');
const celebration = document.querySelector('#celebration');
const celebrationCount = document.querySelector('#celebration-count');
const celebrationParticles = document.querySelector('#celebration-particles');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const plural = new Intl.PluralRules('ru');

const headings = { all: 'Задачи', open: 'В работе', done: 'Выполнено' };
const taskWords = { one: 'задача', few: 'задачи', many: 'задач', other: 'задачи' };
const pendingWrites = [];
let tasks = [];
let status = 'all';
let selectedDate = '';
let week = startOfWeek(new Date());
let editingTask = null;
let deletedTask = null;
let resultsAnimation;

refreshFromStorage();
renderView();

const demoUrl = new URL(window.location.href);
if (demoUrl.searchParams.get('example') === '1') {
  demoUrl.searchParams.delete('example');
  window.history.replaceState(null, '', demoUrl);
  loadExample();
}

window.addEventListener('storage', (event) => {
  if (event.key === null || event.key.startsWith(STORAGE_PREFIX)) refreshFromStorage();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const title = input.value.trim();
  if (!title) {
    input.setCustomValidity('Введи название задачи.');
    input.reportValidity();
    return;
  }

  refreshFromStorage();
  const next = addTask(tasks, title, readPlan(form));
  const task = next[0];
  updateTasks(next, (storage) => saveNewTask(storage, task));
  makeVisible(task);
  form.reset();
  form.elements.date.value = selectedDate;
  updatePlanFields(form);
  planner.open = false;
  renderView({ entering: [task.id] });
  input.focus();
  announcement.textContent = 'Задача «' + task.title + '» добавлена.';
});

for (const editor of [form, editForm]) {
  editor.addEventListener('input', (event) => {
    if (event.target.name === 'title') event.target.setCustomValidity('');
    else updatePlanFields(editor);
  });
}

statusNav.addEventListener('click', (event) => {
  const button = event.target.closest('[data-status]');
  if (!button || status === button.dataset.status) return;

  status = button.dataset.status;
  renderView({ animate: true });
});

search.addEventListener('input', () => renderResults());
searchToggle.addEventListener('click', () => setSearchOpen(searchField.hidden));
search.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    setSearchOpen(false);
  }
});
sort.addEventListener('change', () => renderResults({ animate: true }));

calendarDays.addEventListener('click', (event) => {
  const button = event.target.closest('[data-date]');
  if (!button) return;

  selectDay(selectedDate === button.dataset.date ? '' : button.dataset.date);
});

clearDay.addEventListener('click', () => selectDay(''));
document.querySelector('#prev-week').addEventListener('click', () => shiftWeek(-7));
document.querySelector('#next-week').addEventListener('click', () => shiftWeek(7));
exampleButton.addEventListener('click', () => {
  loadExample();
  input.focus();
});

list.addEventListener('change', (event) => {
  const checkbox = event.target;
  if (!checkbox.matches('.task__toggle')) return;

  const id = checkbox.closest('.task').dataset.id;
  const { checked } = checkbox;
  refreshFromStorage();
  const row = findRow(id);
  if (!row) return;

  row.querySelector('.task__toggle').checked = checked;
  const newlyCompleted = checked && tasks.some((task) => !task.done);
  const next = setTaskDone(tasks, id, checked);
  updateTasks(next, (storage) => saveTaskDone(storage, id, checked));
  if (status !== 'all') {
    focusNeighbor(row, '.task__toggle');
    removeRow(row);
  }
  updateOverview();
  if (newlyCompleted && next.every((task) => task.done)) showCelebration(next.length);
});

list.addEventListener('click', (event) => {
  const button = event.target.closest('.task__delete, .task__edit');
  if (!button) return;

  const id = button.closest('.task').dataset.id;
  refreshFromStorage();
  const row = findRow(id);
  const task = tasks.find((item) => item.id === id);
  if (!row || !task) return;

  if (button.classList.contains('task__edit')) {
    openEditor(task);
    return;
  }

  focusNeighbor(row, '.task__delete');
  updateTasks(deleteTask(tasks, id), (storage) => removeSavedTask(storage, id));
  removeRow(row);
  updateOverview();
  deletedTask = task;
  undoToast.hidden = false;
  announcement.textContent = 'Задача «' + task.title + '» удалена. Доступна отмена удаления.';
});

undoButton.addEventListener('click', () => {
  if (!deletedTask) return;

  refreshFromStorage();
  const task = deletedTask;
  const next = restoreTask(tasks, task);
  if (next !== tasks) {
    updateTasks(next, (storage) => {
      saveNewTask(storage, task);
      saveTaskDetails(storage, task);
      saveTaskDone(storage, task.id, task.done);
    });
  }
  makeVisible(task);
  renderView({ entering: [task.id] });
  hideUndo();
  announcement.textContent = 'Задача «' + task.title + '» восстановлена.';
});

document.querySelector('#undo-close').addEventListener('click', hideUndo);

document.querySelector('#celebration-close').addEventListener('click', () => celebration.close());
celebration.addEventListener('close', () => celebrationParticles.replaceChildren());

editForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const title = editForm.elements.title.value.trim();
  if (!title) {
    editForm.elements.title.setCustomValidity('Введи название задачи.');
    editForm.elements.title.reportValidity();
    return;
  }

  refreshFromStorage();
  const task = tasks.find(({ id }) => id === editingTask.id);
  const draft = { title, ...readPlan(editForm) };
  const changed = Object.entries(draft).filter(([field, value]) => value !== String(editingTask[field] ?? ''));
  if (task && changed.length) {
    const next = editTask(tasks, task.id, { ...task, ...Object.fromEntries(changed) });
    const updated = next.find(({ id }) => id === task.id);
    updateTasks(next, (storage) => saveTaskDetails(storage, updated));
    makeVisible(updated);
    renderView();
    announcement.textContent = 'Изменения задачи сохранены.';
  }
  editDialog.close();
});

document.querySelector('#close-editor').addEventListener('click', () => editDialog.close());
document.querySelector('#cancel-editor').addEventListener('click', () => editDialog.close());
editDialog.addEventListener('close', () => {
  const row = editingTask && findRow(editingTask.id);
  (row?.querySelector('.task__edit') ?? input).focus();
  editingTask = null;
});

function selectDay(key) {
  setSelectedDate(key);
  renderView({ animate: true });
}

function setSelectedDate(key) {
  const draft = readPlan(form);
  const hasDraft = input.value.trim() || draft.date !== selectedDate || draft.time || draft.estimate;
  selectedDate = key;
  if (hasDraft) return;

  form.elements.date.value = key;
  updatePlanFields(form);
}

function shiftWeek(days) {
  week = plusDays(week, days);
  if (selectedDate) selectDay(dateKey(plusDays(fromDateKey(selectedDate), days)));
  else renderCalendar();

  if (!reducedMotion.matches) {
    calendarDays.animate([{ opacity: 0.6, translate: (Math.sign(days) * 7) + 'px' }, { opacity: 1, translate: '0px' }],
      { duration: 200, easing: 'ease-out' });
  }
}

function makeVisible(task) {
  if ((status === 'done' && !task.done) || (status === 'open' && task.done)) status = 'all';
  if (selectedDate && task.date !== selectedDate) {
    setSelectedDate(task.date);
    if (selectedDate) week = startOfWeek(fromDateKey(selectedDate));
  }
  if (!selectTasks([task], { query: search.value }).length) search.value = '';
}

function renderView(options) {
  heading.textContent = headings[status];
  renderResults(options);
  updateOverview();
}

function setSearchOpen(open) {
  searchField.hidden = !open;
  searchToggle.setAttribute('aria-expanded', String(open));
  if (open) {
    search.focus();
    return;
  }

  if (search.value) {
    search.value = '';
    renderResults({ animate: true });
  }
  searchToggle.focus();
}

function currentResults() {
  return selectTasks(tasks, { status, date: selectedDate, query: search.value, sort: sort.value });
}

function renderResults({ animate = false, entering = [] } = {}) {
  const focused = document.activeElement;
  const focusedRow = focused?.closest('.task');

  list.replaceChildren(...currentResults().map((task) => {
    const row = buildRow(task);
    const sequence = entering.indexOf(task.id);
    if (sequence >= 0) {
      row.classList.add('task--new');
      row.style.setProperty('--enter-delay', (sequence * 36) + 'ms');
    }
    return row;
  }));
  updateListVisibility();

  if (focusedRow) {
    const control = ['.task__toggle', '.task__edit', '.task__delete'].find((name) => focused.matches(name));
    const row = findRow(focusedRow.dataset.id);
    (row && control ? row.querySelector(control) : input).focus();
  }

  if (animate && !reducedMotion.matches) {
    resultsAnimation?.cancel();
    resultsAnimation = (list.hidden ? empty : list).animate(
      [{ opacity: 0.45, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 180, easing: 'ease-out' },
    );
  }
}

function buildRow(task) {
  const row = taskTemplate.content.firstElementChild.cloneNode(true);
  row.dataset.id = task.id;
  row.querySelector('.task__toggle').checked = task.done;
  row.querySelector('.task__title').textContent = task.title;

  const date = row.querySelector('.task__date');
  const estimate = row.querySelector('.task__estimate');
  date.hidden = !task.date;
  if (task.date) date.textContent = [formatDay(fromDateKey(task.date), true), task.time].filter(Boolean).join(' · ');
  estimate.hidden = task.estimate === null;
  if (task.estimate !== null) estimate.textContent = '≈ ' + task.estimate + ' мин';
  row.querySelector('.task__metadata').hidden = date.hidden && estimate.hidden;
  row.querySelector('.task__edit').setAttribute('aria-label', 'Изменить задачу «' + task.title + '»');
  row.querySelector('.task__delete').setAttribute('aria-label', 'Удалить задачу «' + task.title + '»');
  return row;
}

function renderCalendar() {
  const planned = new Map();
  for (const task of tasks) {
    if (task.date) planned.set(task.date, (planned.get(task.date) ?? 0) + 1);
  }
  const today = dateKey(new Date());
  weekRange.textContent = formatWeek(week);
  clearDay.setAttribute('aria-pressed', String(!selectedDate));

  if (!calendarDays.querySelector('.calendar-day')) {
    calendarDays.append(...Array.from({ length: 7 }, () => dayTemplate.content.firstElementChild.cloneNode(true)));
  }

  let selectedIndex = -1;
  calendarDays.querySelectorAll('.calendar-day').forEach((button, index) => {
    const date = plusDays(week, index);
    const key = dateKey(date);
    const count = planned.get(key) ?? 0;
    if (key === selectedDate) selectedIndex = index;

    button.dataset.date = key;
    button.classList.toggle('has-tasks', count > 0);
    button.setAttribute('aria-pressed', String(key === selectedDate));
    button.setAttribute('aria-label', formatDay(date) + ', ' + taskCount(count));
    if (key === today) button.setAttribute('aria-current', 'date');
    else button.removeAttribute('aria-current');
    button.querySelector('.calendar-day__weekday').textContent = formatWeekday(date);
    button.querySelector('.calendar-day__number').textContent = date.getDate();
  });

  if (selectedIndex >= 0) daySelector.style.setProperty('--day-index', selectedIndex);
  daySelector.classList.toggle('is-visible', selectedIndex >= 0);
}

function updateOverview() {
  const scoped = selectedDate ? tasks.filter((task) => task.date === selectedDate) : tasks;
  const done = scoped.filter((task) => task.done).length;
  const counts = { all: scoped.length, open: scoped.length - done, done };
  for (const button of statusNav.querySelectorAll('[data-status]')) {
    button.setAttribute('aria-pressed', String(button.dataset.status === status));
    button.querySelector('.status-nav__count').textContent = counts[button.dataset.status];
  }

  doneCount.textContent = done;
  totalCount.textContent = scoped.length;
  summary.textContent = done + ' из ' + scoped.length + ' задач';
  const percent = scoped.length ? (done / scoped.length) * 100 : 0;
  progress.style.setProperty('--progress', percent + '%');
  progress.style.setProperty('--segment', (100 / Math.min(scoped.length || 5, 8)) + '%');
  visibleCount.textContent = taskCount(currentResults().length);
  renderCalendar();
}

function updateListVisibility() {
  const hasRows = list.childElementCount > 0;
  list.hidden = !hasRows;
  empty.hidden = hasRows;

  if (!hasRows) {
    const query = search.value.trim();
    const isNew = tasks.length === 0 && !query && !selectedDate && status === 'all';
    if (query) emptyTitle.textContent = 'Ничего не найдено';
    else if (selectedDate) emptyTitle.textContent = 'На этот день задач нет';
    else if (status === 'done') emptyTitle.textContent = 'Выполненных задач пока нет';
    else if (status === 'open') emptyTitle.textContent = 'Задач в работе нет';
    else emptyTitle.textContent = 'Пока нет задач';
    emptyText.textContent = query ? 'Попробуй другой запрос.' : isNew ? 'Добавь свою или открой пример.' : '';
    emptyText.hidden = !emptyText.textContent;
    exampleButton.hidden = !isNew;
  }

  visibleCount.textContent = taskCount(currentResults().length);
}

function taskCount(count) {
  return count + ' ' + taskWords[plural.select(count)];
}

function openEditor(task) {
  editingTask = task;
  editForm.elements.title.value = task.title;
  editForm.elements.title.setCustomValidity('');
  editForm.elements.date.value = task.date;
  editForm.elements.time.value = task.time;
  editForm.elements.estimate.value = task.estimate ?? '';
  updatePlanFields(editForm);
  editDialog.showModal();
  editForm.elements.title.select();
}

function readPlan(editor) {
  return {
    date: editor.elements.date.value,
    time: editor.elements.time.value,
    estimate: editor.elements.estimate.value,
  };
}

function updatePlanFields(editor) {
  const { date, time, estimate } = readPlan(editor);
  editor.elements.time.disabled = !date;
  if (!date) editor.elements.time.value = '';
  if (editor !== form) return;

  const pieces = [];
  if (date) {
    pieces.push(formatDay(fromDateKey(date), true));
    if (time) pieces.push(time);
  }
  if (estimate) pieces.push('≈ ' + estimate + ' мин');
  plannerLabel.textContent = pieces.length ? pieces.join(' · ') : 'Запланировать';
}

function hideUndo() {
  const hadFocus = undoToast.contains(document.activeElement);
  undoToast.hidden = true;
  deletedTask = null;
  if (hadFocus) input.focus();
}

function focusNeighbor(row, control) {
  if (!row.contains(document.activeElement)) return;
  const activeRows = Array.from(list.querySelectorAll('.task:not([inert])'));
  const index = activeRows.indexOf(row);
  const neighbor = activeRows[index + 1] ?? activeRows[index - 1];
  (neighbor?.querySelector(control) ?? input).focus();
}

function findRow(id) {
  return list.querySelector('.task[data-id="' + CSS.escape(id) + '"]:not([inert])');
}

function removeRow(row) {
  function finish() {
    row.remove();
    updateListVisibility();
  }

  if (reducedMotion.matches) {
    finish();
    return;
  }

  row.inert = true;
  row.classList.remove('task--new');
  row.classList.add('task--leaving');
  const animation = row.animate(
    [
      { height: row.getBoundingClientRect().height + 'px', opacity: 1, transform: 'translateX(0)' },
      { height: '0px', opacity: 0, transform: 'translateX(8px)' },
    ],
    { duration: 220, easing: 'cubic-bezier(0.35, 0, 0.25, 1)', fill: 'forwards' },
  );
  animation.finished.then(finish, finish);
}

function refreshFromStorage() {
  if (pendingWrites.length) return;
  let saved;
  try {
    saved = loadTasks(window.localStorage);
  } catch {
    showStorageError();
    return;
  }

  if (JSON.stringify(saved) === JSON.stringify(tasks)) return;
  tasks = saved;
  renderView();
}

function updateTasks(next, write) {
  tasks = next;
  pendingWrites.push(write);

  try {
    const storage = window.localStorage;
    while (pendingWrites.length) {
      pendingWrites[0](storage);
      pendingWrites.shift();
    }
    storageMessage.hidden = true;
    storageAnnouncement.textContent = '';
  } catch {
    showStorageError();
  }
}

function showStorageError() {
  storageAnnouncement.textContent = storageMessage.textContent;
  storageMessage.hidden = false;
}

function showCelebration(count) {
  celebrationCount.textContent = count + ' из ' + count;
  if (!reducedMotion.matches) {
    const spread = Math.min(window.innerWidth, window.innerHeight);
    const pieces = Array.from({ length: 26 }, (_, index) => {
      const piece = document.createElement('span');
      const angle = index * Math.PI * 2 / 26 + (index % 2 ? 0.06 : -0.07);
      const distance = spread * (0.25 + (index % 5) * 0.065);
      piece.style.setProperty('--x', Math.round(Math.cos(angle) * distance) + 'px');
      piece.style.setProperty('--y', Math.round(Math.sin(angle) * distance) + 'px');
      piece.style.setProperty('--angle', (index * 47 % 360) + 'deg');
      piece.style.setProperty('--delay', (index % 6) * 27 + 'ms');
      return piece;
    });
    celebrationParticles.replaceChildren(...pieces);
  }
  celebration.showModal();
}

function loadExample() {
  refreshFromStorage();
  if (tasks.length) return;
  const today = new Date();
  const examples = [
    { title: 'Проверить мобильную версию', date: dateKey(today), time: '10:30', estimate: 25 },
    { title: 'Разобрать заметки после встречи', date: dateKey(today), time: '13:15', estimate: 30 },
    { title: 'Отправить макет на согласование', date: dateKey(plusDays(today, 1)), time: '11:00', estimate: 20 },
    { title: 'Собрать вопросы к созвону', estimate: 15 },
  ];
  let next = examples.reduce((entries, { title, ...plan }) => addTask(entries, title, plan), []);
  next = setTaskDone(next, next.at(-1).id, true);
  updateTasks(next, (storage) => {
    for (const task of next) {
      saveNewTask(storage, task);
      if (task.done) saveTaskDone(storage, task.id, true);
    }
  });
  renderView({ entering: currentResults().map(({ id }) => id) });
  announcement.textContent = 'Добавлено четыре примера задач.';
}
