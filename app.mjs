import {
  addTask, deleteTask, editTask, groupTasksByDate, hasImportedTemplate, loadTasks, removeSavedTask, restoreTask, saveNewTask,
  saveTaskDetails, saveTaskDone, saveTemplate, selectTasks, setTaskDone, STORAGE_PREFIX, TASK_ICONS,
} from './tasks.mjs';
import { dateKey, formatDay, fromDateKey, plusDays } from './calendar.mjs';
import { createDateRail } from './date-rail.mjs';
import { createGuide } from './guide.mjs';
import { createTaskMenu } from './task-menu.mjs';
import { createPlanPickers } from './planner-pickers.mjs';
import { animatePanelEntry, bindDialogDismissal, createDetailsDisclosure, createPanelDisclosure, resizePanel } from './disclosures.mjs';
import { initTelegram } from './telegram.mjs';
import { createTemplateLibrary } from './template-library.mjs';
import { readTemplateId } from './templates.mjs';

const form = document.querySelector('#task-form');
const input = document.querySelector('#task-title');
const planner = document.querySelector('#composer-plan');
const planLabel = document.querySelector('#composer-plan-label');
const list = document.querySelector('#task-list');
const dayResults = document.querySelector('#day-results');
const heroProgress = document.querySelector('.progress');
const taskTemplate = document.querySelector('#task-template');
const groupTemplate = document.querySelector('#group-template');
const summary = document.querySelector('#task-summary');
const doneCount = document.querySelector('#task-done');
const totalCount = document.querySelector('#task-total');
const progress = document.querySelector('#task-progress');
const empty = document.querySelector('#task-empty');
const emptyTitle = document.querySelector('#empty-title');
const emptyText = document.querySelector('#empty-text');
const emptyTemplateButton = document.querySelector('#empty-template-library');
const announcement = document.querySelector('#task-announcement');
const storageAnnouncement = document.querySelector('#storage-announcement');
const storageMessage = document.querySelector('#storage-message');
const statusNav = document.querySelector('#status-nav');
const search = document.querySelector('#task-search');
const listOptionsToggle = document.querySelector('#list-options-toggle');
const listOptions = document.querySelector('#list-options');
const resetListOptions = document.querySelector('#reset-list-options');
const sort = document.querySelector('#task-sort');
const visibleCount = document.querySelector('#visible-count');
const clearDay = document.querySelector('#clear-day');
const editDialog = document.querySelector('#edit-dialog');
const editForm = document.querySelector('#edit-form');
const editMessage = document.querySelector('#edit-message');
const editPlan = document.querySelector('#edit-plan');
const editContent = document.querySelector('#edit-content');
const editorSurface = editForm.querySelector('.editor-panels');
const editorTabs = [...editForm.querySelectorAll('[role=tab]')];
const undoToast = document.querySelector('#undo-toast');
const undoButton = document.querySelector('#undo-delete');
const celebration = document.querySelector('#celebration');
const celebrationCount = document.querySelector('#celebration-count');
const celebrationHeading = document.querySelector('#celebration-heading');
const celebrationLine = document.querySelector('#celebration-line');
const celebrationParticles = document.querySelector('#celebration-particles');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const motion = getComputedStyle(document.documentElement);
const settleDuration = parseFloat(motion.getPropertyValue('--motion-settle')) || 280;
const stateDuration = parseFloat(motion.getPropertyValue('--motion-normal')) || 200;
const briefDuration = parseFloat(motion.getPropertyValue('--motion-fast')) || 140;
const inkDuration = parseFloat(motion.getPropertyValue('--motion-ink')) || 235;
const easing = motion.getPropertyValue('--ease').trim();
const plural = new Intl.PluralRules('ru');
const initialUrl = new URL(window.location.href);
const incomingTemplate = readTemplateId(initialUrl);

const taskWords = { one: 'задача', few: 'задачи', many: 'задач', other: 'задачи' };
const pendingWrites = [];
let tasks = [];
let status = 'all';
let selectedDate = '';
let editingTask = null;
let deletedTask = null;
let resultsAnimation;
let resultsShadow;
let celebrationTimer;
let handledInvalid = false;

const dateRail = createDateRail({
  viewport: document.querySelector('#calendar-viewport'),
  track: document.querySelector('#week-days'),
  selector: document.querySelector('#day-selector'),
  template: document.querySelector('#day-template'),
  title: document.querySelector('#week-range'),
  previous: document.querySelector('#prev-week'),
  next: document.querySelector('#next-week'),
  reducedMotion,
  countLabel: taskCount,
  onSelect: (date) => selectDay(date === selectedDate ? '' : date),
});

for (const event of ['pointerdown', 'keydown', 'input']) {
  document.addEventListener(event, () => clearTimeout(celebrationTimer), { capture: true });
}

for (const mount of document.querySelectorAll('[data-mascot]')) {
  mount.append(document.querySelector('#mascot-template').content.cloneNode(true));
}
for (const options of document.querySelectorAll('.icon-options')) buildIconOptions(options);
const plannerDisclosure = createDetailsDisclosure(planner, { reducedMotion });
const filterDisclosure = createPanelDisclosure(listOptions, { reducedMotion, trigger: listOptionsToggle });
const undoDisclosure = createPanelDisclosure(undoToast, { reducedMotion, layout: 'floating' });
const clearDayDisclosure = createPanelDisclosure(clearDay, { reducedMotion, layout: 'inline' });
const resetDisclosure = createPanelDisclosure(resetListOptions, { reducedMotion, trigger: listOptionsToggle });
const storageDisclosure = createPanelDisclosure(storageMessage, { reducedMotion });
const editorMessageDisclosure = createPanelDisclosure(editMessage, { reducedMotion });
const emptyHintDisclosure = createPanelDisclosure(emptyText, { reducedMotion });
const emptyTemplateDisclosure = createPanelDisclosure(emptyTemplateButton, { reducedMotion });
const footerTemplateDisclosure = createPanelDisclosure(document.querySelector('#footer-template-library'), { reducedMotion, layout: 'inline' });
const emptyDisclosure = createPanelDisclosure(empty, { reducedMotion, layout: 'floating' });
const editorPanels = [editContent, editPlan].map((panel, index) => createPanelDisclosure(panel, {
  reducedMotion, layout: 'floating', trigger: editorTabs[index],
}));
const dismissEditor = bindDialogDismissal(editDialog, reducedMotion);
const dismissCelebration = bindDialogDismissal(celebration, reducedMotion);
const pickers = createPlanPickers({ reducedMotion });
const taskMenu = createTaskMenu({
  dialog: document.querySelector('#task-actions'),
  onAction: handleTaskAction,
  onOpen: () => telegram.acknowledge(),
  isAvailable: (row) => row.dataset.practiceTask !== 'locked',
});
updatePlanFields(form);
refreshFromStorage();
renderView();

const guide = createGuide({
  reducedMotion,
  deferIntro: Boolean(incomingTemplate || tasks.length),
  plannerDisclosure,
  taskMenu,
  showPreview: () => showCelebration(0, true),
  getSelectedDate: () => selectedDate,
  restoreDate: (date) => { if (selectedDate !== date) selectDay(date); },
});

const telegram = initTelegram();
const templateLibrary = createTemplateLibrary({
  incomingTemplate, input, reducedMotion, taskCount,
  isImported: (id) => hasImportedTemplate(window.localStorage, id),
  importPlan(id) {
    const storage = window.localStorage;
    flushPendingWrites(storage);
    return saveTemplate(storage, id);
  },
  didImport(entries) {
    tasks = loadTasks(window.localStorage);
    status = 'all';
    search.value = '';
    setSelectedDate('');
    renderView({ entering: entries.map(({ id }) => id) });
    findRow(entries[0].id)?.querySelector('.task__toggle').focus();
    telegram.acknowledge();
    announcement.textContent = 'Добавлено ' + taskCount(entries.length) + ' из шаблона.';
    guide.reactToImport();
  },
});
rotateSuggestions();

reducedMotion.addEventListener('change', () => {
  if (!reducedMotion.matches) return;
  for (const animation of document.getAnimations()) animation.cancel();
});

if (initialUrl.searchParams.get('example') === '1') {
  initialUrl.searchParams.delete('example');
  window.history.replaceState(null, '', initialUrl);
  if (!incomingTemplate) loadExample();
}

window.addEventListener('storage', (event) => {
  if (event.key !== null && !event.key.startsWith(STORAGE_PREFIX)) return;
  refreshFromStorage();
  templateLibrary.refresh();
});

input.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing) return;

  event.preventDefault();
  form.requestSubmit();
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
  writePlanDate(form, selectedDate);
  updatePlanFields(form);
  plannerDisclosure.setOpen(false);
  renderView({ entering: [task.id] });
  input.focus();
  announcement.textContent = 'Задача «' + task.title + '» добавлена.';
  guide.reactToAdd(next.filter((item) => !item.done).length, task.icon);
});

for (const editor of [form, editForm]) {
  editor.addEventListener('input', (event) => {
    if (event.target.name === 'title') event.target.setCustomValidity('');
    else updatePlanFields(editor);
  });
}
editForm.addEventListener('invalid', (event) => {
  if (handledInvalid) return;
  handledInvalid = true;
  selectEditorTab(editPlan.contains(event.target) ? 1 : 0);
  setTimeout(() => { handledInvalid = false; }, 0);
}, { capture: true });

for (const [index, tab] of editorTabs.entries()) {
  tab.addEventListener('click', () => selectEditorTab(index));
  tab.addEventListener('keydown', (event) => {
    const target = { ArrowLeft: 1 - index, ArrowRight: 1 - index, Home: 0, End: 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    selectEditorTab(target);
    editorTabs[target].focus();
  });
}

statusNav.addEventListener('click', (event) => {
  const button = event.target.closest('[data-status]');
  if (!button || status === button.dataset.status) return;

  status = button.dataset.status;
  renderView({ animate: true });
});

search.addEventListener('input', () => renderResults({ animate: true, live: true }));
listOptionsToggle.addEventListener('click', () => setListOptionsOpen(!filterDisclosure.isOpen));
listOptions.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  setListOptionsOpen(false);
  listOptionsToggle.focus();
});
resetListOptions.addEventListener('click', () => {
  status = 'all';
  search.value = '';
  sort.value = 'schedule';
  renderView({ animate: true });
  listOptionsToggle.focus();
});
sort.addEventListener('change', () => renderResults({ animate: true }));

clearDay.addEventListener('click', () => {
  selectDay('');
  document.querySelector('.calendar-day[tabindex="0"]')?.focus({ preventScroll: true });
});

list.addEventListener('change', (event) => {
  const checkbox = event.target;
  if (!checkbox.matches('.task__toggle')) return;

  const id = checkbox.closest('.task').dataset.id;
  const { checked } = checkbox;
  refreshFromStorage();
  const row = findRow(id);
  if (!row) return;

  clearTimeout(celebrationTimer);
  row.querySelector('.task__toggle').checked = checked;
  const newlyCompleted = checked && tasks.some((task) => !task.done);
  const next = setTaskDone(tasks, id, checked);
  if (checked && !reducedMotion.matches) playCheckedFeedback(row);
  if (!checked) {
    row.classList.remove('task--just-done');
    guide.reactToReopen();
  }
  updateTasks(next, (storage) => saveTaskDone(storage, id, checked));
  if (checked) telegram.completeTask();
  if (status !== 'all') {
    focusNeighbor(row, '.task__toggle');
    removeRow(row, { delay: checked ? Math.round(inkDuration / 2) : 0 });
  }
  updateOverview();
  if (newlyCompleted && next.every((task) => task.done)) {
    guide.reactToCheck(0, next.length);
    if (reducedMotion.matches) showCelebration(next.length);
    else {
      celebrationTimer = setTimeout(() => {
        if (tasks.length === next.length && tasks.every((task) => task.done) && !editDialog.open) {
          showCelebration(tasks.length);
        }
      }, inkDuration + 60);
    }
  } else if (checked) {
    guide.reactToCheck(next.filter((task) => !task.done).length, next.length);
  }
});

function handleTaskAction(action, row) {
  if (row.hasAttribute('data-practice-task')) {
    guide.handlePracticeAction(action);
    return;
  }
  if (action === 'toggle') {
    row.querySelector('.task__toggle').click();
    return;
  }
  const id = row.dataset.id;
  if (action === 'delete') {
    removeTask(id);
    return;
  }
  refreshFromStorage();
  const task = tasks.find((item) => item.id === id);
  if (task && findRow(id)) openEditor(task);
}

function removeTask(id) {
  refreshFromStorage();
  const task = tasks.find((item) => item.id === id);
  if (!task) return false;

  const row = findRow(id);
  if (row) focusNeighbor(row, '.task__edit');
  if (taskMenu.row && list.contains(taskMenu.row)) taskMenu.close(false);
  updateTasks(deleteTask(tasks, id), (storage) => removeSavedTask(storage, id));
  if (row) removeRow(row);
  else updateListVisibility();
  updateOverview();
  deletedTask = task;
  undoDisclosure.setOpen(true);
  announcement.textContent = 'Задача «' + task.title + '» удалена. Доступна отмена удаления.';
  return true;
}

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
  guide.reactToUndo();
});

document.querySelector('#undo-close').addEventListener('click', hideUndo);

document.querySelector('#celebration-close').addEventListener('click', dismissCelebration);
celebration.addEventListener('close', () => { if (!celebration.open) celebrationParticles.replaceChildren(); });

editForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (editDialog.hasAttribute('data-closing')) return;
  const title = editForm.elements.title.value.trim();
  if (!title) {
    selectEditorTab(0);
    editForm.elements.title.setCustomValidity('Введи название задачи.');
    editForm.elements.title.reportValidity();
    return;
  }

  refreshFromStorage();
  const task = tasks.find(({ id }) => id === editingTask.id);
  if (!task) {
    showEditorMessage('Задача удалена в другой вкладке. Здесь можно скопировать внесённые изменения.');
    return;
  }

  const draft = { title, ...readPlan(editForm) };
  const changed = Object.entries(draft).filter(([field, value]) => value !== String(editingTask[field] ?? ''));
  if (changed.length) {
    const next = editTask(tasks, task.id, { ...task, ...Object.fromEntries(changed) });
    const updated = next.find(({ id }) => id === task.id);
    updateTasks(next, (storage) => saveTaskDetails(storage, updated));
    makeVisible(updated);
    renderView({ entering: [task.id] });
    announcement.textContent = 'Изменения задачи сохранены.';
  }
  dismissEditor();
});

document.querySelector('#close-editor').addEventListener('click', dismissEditor);
document.querySelector('#cancel-editor').addEventListener('click', dismissEditor);
document.querySelector('#delete-editor').addEventListener('click', () => {
  if (!editingTask || editDialog.hasAttribute('data-closing')) return;
  if (removeTask(editingTask.id)) dismissEditor();
  else showEditorMessage('Задача уже удалена в другой вкладке.');
});
editDialog.addEventListener('close', () => {
  if (editDialog.open) return;
  const row = editingTask && findRow(editingTask.id);
  if (editingTask?.id === deletedTask?.id && !undoToast.hidden) undoButton.focus({ preventScroll: true });
  else (row?.querySelector('.task__edit') ?? input).focus();
  editingTask = null;
});

function selectDay(key) {
  const dayDirection = key ? Math.sign(key.localeCompare(selectedDate || dateRail.centered)) || 1 : -1;
  const teaching = document.body.classList.contains('guide-open');
  setSelectedDate(key);
  renderView({ animate: !teaching, dayDirection });
  if (key) dateRail.showDay(key, { instant: teaching });
  if (!teaching) {
    telegram.acknowledge();
    guide.reactToDay();
  }
}

function setSelectedDate(key) {
  const draft = readPlan(form);
  const hasDraft = input.value.trim() || draft.date !== selectedDate || draft.time || draft.estimate || draft.icon;
  selectedDate = key;
  if (hasDraft) return;

  writePlanDate(form, key);
  updatePlanFields(form);
}

function makeVisible(task) {
  if ((status === 'done' && !task.done) || (status === 'open' && task.done)) status = 'all';
  if (selectedDate && task.date !== selectedDate) {
    setSelectedDate(task.date);
    if (selectedDate) dateRail.showDay(selectedDate);
  }
  if (!selectTasks([task], { query: search.value }).length) search.value = '';
}

function renderView(options) {
  renderResults(options);
  updateOverview();
}

function setListOptionsOpen(open) {
  filterDisclosure.setOpen(open);
  listOptionsToggle.setAttribute('aria-expanded', String(open));
}

function rotateSuggestions() {
  const hint = document.querySelector('#task-suggestion');
  const suggestions = [
    hint.textContent, 'Вернуть книгу', 'Спасти бананы', 'Забрать посылку',
    'Найти пару носку', 'Выгулять пса', 'Разморозить ужин',
  ];
  let index = 0;
  setInterval(async () => {
    if (document.hidden || document.activeElement === input || input.value || reducedMotion.matches || document.body.classList.contains('guide-open')) return;
    const out = hint.animate(
      [{ opacity: 1 }, { opacity: 0 }],
      { duration: briefDuration, easing, fill: 'forwards' },
    );
    try { await out.finished; } catch { return; }
    if (document.activeElement === input || input.value || reducedMotion.matches) {
      out.cancel();
      return;
    }
    index = (index + 1) % suggestions.length;
    hint.textContent = suggestions[index];
    out.cancel();
    if (!reducedMotion.matches) {
      hint.animate([{ opacity: 0 }, { opacity: 1 }], { duration: stateDuration, easing });
    }
  }, 3600);
}

function currentResults() {
  return selectTasks(tasks, { status, date: selectedDate, query: search.value, sort: sort.value });
}

function renderResults({ animate = false, dayDirection, entering = [], live = false } = {}) {
  const turning = dayDirection !== undefined;
  const useMotion = animate && !reducedMotion.matches;
  const duration = turning ? settleDuration : live ? briefDuration : stateDuration;
  const source = list.hidden ? empty : list;
  const outgoing = useMotion && !live ? cloneResults(source) : null;
  const previous = outgoing && getComputedStyle(source);
  const departure = previous && { opacity: previous.opacity, transform: previous.transform };
  const visible = currentResults();
  if (live) {
    const displayed = [...list.querySelectorAll('.task:not([inert])')];
    if (displayed.length === visible.length && displayed.every((row, index) => row.dataset.id === visible[index].id)) {
      updateListVisibility({ animateSwap: false });
      return;
    }
  }

  resultsAnimation?.cancel();
  resultsShadow?.remove();
  resultsShadow = null;
  const focused = document.activeElement;
  const menuFocused = focused?.closest('#task-actions');
  const focusedRow = menuFocused ? taskMenu.row : focused?.closest('.task');
  if (taskMenu.row && list.contains(taskMenu.row)) taskMenu.close(false);

  resizePanel(dayResults, () => {
    if (selectedDate) {
      const rows = document.createElement('ul');
      rows.className = 'task-group__rows';
      rows.setAttribute('role', 'list');
      rows.setAttribute('aria-label', 'Задачи на выбранный день');
      appendRows(rows, visible, entering);
      list.replaceChildren(rows);
    } else {
      const stats = getDayStats();
      list.replaceChildren(...groupTasksByDate(visible).map(([date, entries]) =>
        buildGroup(date, entries, stats.get(date), entering),
      ));
    }
    updateListVisibility({ animateSwap: !animate && !entering.length, animateEmpty: !useMotion });
  }, reducedMotion, { animate: animate || Boolean(entering.length), duration });

  if (focusedRow) {
    const control = menuFocused || focused.matches('.task__edit') ? '.task__edit' : '.task__toggle';
    const row = findRow(focusedRow.dataset.id);
    (row?.querySelector(control) ?? listOptionsToggle).focus({ preventScroll: true });
  }

  if (!useMotion) return;
  if (outgoing) {
    resultsShadow = outgoing;
    dayResults.append(outgoing);
    const out = outgoing.animate([
      departure,
      { opacity: 0, transform: dayDirection ? `translateX(${-dayDirection * 13}px) rotate(${-dayDirection * 0.4}deg)` : 'translateY(-3px)' },
    ], { duration: turning ? stateDuration : briefDuration, easing });
    const release = () => {
      if (resultsShadow === outgoing) resultsShadow = null;
      outgoing.remove();
    };
    out.finished.then(release, release);
  }
  const from = dayDirection ? `translateX(${dayDirection * 14}px) rotate(${dayDirection * 0.4}deg)` : 'translateY(3px)';
  resultsAnimation = (list.hidden ? empty : list).animate(
    [{ opacity: turning ? 0.45 : 0.77, transform: from }, { opacity: 1, transform: 'none' }],
    { duration, easing },
  );
}

function cloneResults(source) {
  const copy = source.cloneNode(true);
  copy.removeAttribute('id');
  for (const child of copy.querySelectorAll('[id]')) child.removeAttribute('id');
  copy.classList.add('day-results__outgoing');
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  return copy;
}

function appendRows(container, entries, entering) {
  for (const task of entries) {
    const row = buildRow(task);
    const sequence = entering.indexOf(task.id);
    if (sequence >= 0) {
      row.classList.add('task--new');
      row.style.setProperty('--enter-delay', (sequence * 36) + 'ms');
    }
    container.append(row);
  }
}

function buildGroup(key, entries, stats, entering) {
  const group = groupTemplate.content.firstElementChild.cloneNode(true);
  const title = group.querySelector('.task-group__title');
  const rows = group.querySelector('.task-group__rows');
  const date = key ? fromDateKey(key) : null;

  group.dataset.date = key;
  title.textContent = date ? formatDay(date, date.getFullYear() !== new Date().getFullYear()) : 'Без даты';
  updateGroupProgress(group, stats);
  appendRows(rows, entries, entering);
  return group;
}

function getDayStats() {
  const stats = new Map();
  for (const task of tasks) {
    const day = stats.get(task.date) ?? { total: 0, done: 0 };
    day.total += 1;
    if (task.done) day.done += 1;
    stats.set(task.date, day);
  }
  return stats;
}

function updateGroupProgress(group, stats) {
  if (!stats?.total) return;
  const meter = group.querySelector('.task-group__progress');
  meter.setAttribute('aria-label', 'Выполнено в группе «' + group.querySelector('.task-group__title').textContent + '»');
  meter.setAttribute('aria-valuenow', stats.done);
  meter.setAttribute('aria-valuemax', stats.total);
  meter.style.setProperty('--fill', stats.done / stats.total);
  writeCount(meter.querySelector('.task-group__count'), stats.done + ' / ' + stats.total);
}

function buildRow(task) {
  const row = taskTemplate.content.firstElementChild.cloneNode(true);
  row.dataset.id = task.id;
  const checkbox = row.querySelector('.task__toggle');
  checkbox.checked = task.done;
  checkbox.setAttribute('aria-label', task.title);
  row.querySelector('.task__title').textContent = task.title;
  const icon = row.querySelector('.task__icon');
  icon.hidden = !task.icon;
  if (task.icon) icon.dataset.icon = task.icon;


  const date = row.querySelector('.task__date');
  const estimate = row.querySelector('.task__estimate');
  date.textContent = task.time;
  date.hidden = !task.time;
  estimate.hidden = task.estimate === null;
  if (task.estimate !== null) estimate.textContent = '≈ ' + task.estimate + ' мин';
  const metadata = row.querySelector('.task__metadata');
  const edit = row.querySelector('.task__edit');
  metadata.hidden = date.hidden && estimate.hidden;
  edit.setAttribute('aria-label', 'Действия с задачей «' + task.title + '»');
  if (!metadata.hidden) {
    metadata.id = 'task-meta-' + task.id;
    edit.setAttribute('aria-describedby', metadata.id);
    checkbox.setAttribute('aria-describedby', metadata.id);
  }
  return row;
}

function renderCalendar() {
  const planned = new Map();
  for (const task of tasks) {
    if (task.date) planned.set(task.date, (planned.get(task.date) ?? 0) + 1);
  }
  clearDayDisclosure.setOpen(Boolean(selectedDate), { animate: !document.body.classList.contains('guide-open') });
  dateRail.update(selectedDate, planned);
}

function updateOverview() {
  const scoped = selectedDate ? tasks.filter((task) => task.date === selectedDate) : tasks;
  const done = scoped.filter((task) => task.done).length;
  const counts = { all: scoped.length, open: scoped.length - done, done };
  for (const button of statusNav.querySelectorAll('[data-status]')) {
    button.setAttribute('aria-pressed', String(button.dataset.status === status));
    writeCount(button.querySelector('.status-nav__count'), counts[button.dataset.status]);
  }

  heroProgress.setAttribute('aria-hidden', String(!scoped.length));
  const changed = doneCount.textContent !== String(done) || totalCount.textContent !== String(scoped.length);
  doneCount.textContent = done;
  totalCount.textContent = scoped.length;
  if (changed && scoped.length) animatePanelEntry(doneCount.closest('.progress__count'), reducedMotion, { duration: briefDuration, offset: '0.12rem' });
  summary.textContent = done + ' из ' + scoped.length + (scoped.length === 1 ? ' задачи' : ' задач');
  progress.style.setProperty('--fill', scoped.length ? done / scoped.length : 0);
  progress.style.setProperty('--segment', (100 / Math.min(scoped.length || 5, 8)) + '%');
  if (!selectedDate) {
    const stats = getDayStats();
    for (const group of list.querySelectorAll('.task-group')) updateGroupProgress(group, stats.get(group.dataset.date));
  }
  renderCalendar();
}

function writeCount(element, count) {
  const value = String(count);
  if (element.textContent === value) return;
  element.textContent = value;
  if (element.isConnected) animatePanelEntry(element, reducedMotion, { duration: briefDuration, offset: '0.12rem' });
}

function updateListVisibility({ animateSwap = true, animateEmpty = true } = {}) {
  const hasRows = Boolean(list.querySelector('.task'));
  const swapped = list.hidden === hasRows;
  const teaching = document.body.classList.contains('guide-open');
  list.hidden = !hasRows;
  emptyDisclosure.setOpen(!hasRows, { animate: animateEmpty && !teaching && (animateSwap || hasRows) });

  if (!hasRows) {
    const previousTitle = emptyTitle.textContent;
    const query = search.value.trim();
    const isNew = tasks.length === 0 && !query && !selectedDate && status === 'all';
    if (query) emptyTitle.textContent = 'Ничего не найдено';
    else if (selectedDate && status === 'done') emptyTitle.textContent = 'На этот день нет выполненных задач';
    else if (selectedDate && status === 'open') emptyTitle.textContent = 'На этот день нет задач в работе';
    else if (selectedDate) emptyTitle.textContent = 'На этот день задач нет';
    else if (status === 'done') emptyTitle.textContent = 'Выполненных задач пока нет';
    else if (status === 'open') emptyTitle.textContent = 'Задач в работе нет';
    else emptyTitle.textContent = 'Пока нет задач';
    const hint = query ? 'Попробуй другой запрос.' : '';
    if (hint) emptyText.textContent = hint;
    emptyHintDisclosure.setOpen(Boolean(hint), { animate: animateEmpty && !swapped && !teaching });
    emptyTemplateDisclosure.setOpen(isNew, { animate: animateEmpty && !swapped && !teaching });
    if (animateEmpty && !swapped && !teaching && previousTitle !== emptyTitle.textContent) animatePanelEntry(emptyTitle, reducedMotion);
  }

  footerTemplateDisclosure.setOpen(hasRows || tasks.length > 0 || Boolean(selectedDate || search.value.trim()) || status !== 'all', { animate: animateEmpty && !teaching });
  const filtered = status !== 'all' || Boolean(search.value.trim()) || sort.value !== 'schedule';
  listOptionsToggle.toggleAttribute('data-filtered', filtered);
  listOptionsToggle.setAttribute('aria-label', filtered ? 'Поиск и фильтры, есть настройки' : 'Поиск и фильтры');
  resetDisclosure.setOpen(filtered, { animate: !teaching });
  visibleCount.textContent = taskCount(currentResults().length);
  if (swapped && hasRows && animateSwap && !teaching) animatePanelEntry(list, reducedMotion);
}

function taskCount(count) {
  return count + ' ' + taskWords[plural.select(count)];
}

function openEditor(task) {
  editingTask = task;
  editMessage.textContent = '';
  editorMessageDisclosure.setOpen(false, { animate: false });
  editForm.elements.title.value = task.title;
  editForm.elements.title.setCustomValidity('');
  writePlanDate(editForm, task.date);
  editForm.elements.time.value = task.time;
  editForm.elements.estimate.value = task.estimate ?? '';
  editForm.elements.icon.value = task.icon;
  editForm.elements.notes.value = task.notes;
  selectEditorTab(0, { animate: false });
  updatePlanFields(editForm);
  editDialog.showModal();
  document.querySelector('#edit-heading').focus({ preventScroll: true });
}

function showEditorMessage(text) {
  editMessage.textContent = text;
  editorMessageDisclosure.setOpen(true);
}

function selectEditorTab(selected, { animate = true } = {}) {
  resizePanel(editorSurface, () => {
    for (const [index, tab] of editorTabs.entries()) {
      tab.setAttribute('aria-selected', String(index === selected));
      tab.tabIndex = index === selected ? 0 : -1;
      editorPanels[index].setOpen(index === selected, { animate });
    }
  }, reducedMotion, { animate });
}

function readPlan(editor) {
  return {
    date: editor.elements.date.value,
    time: editor.elements.time.value,
    estimate: editor.elements.estimate.value,
    icon: editor.elements.icon.value,
    notes: editor.elements.notes?.value ?? '',
  };
}

function writePlanDate(editor, date) {
  editor.elements.date.value = date;
}

function updatePlanFields(editor) {
  const { date, estimate, icon } = readPlan(editor);
  editor.elements.time.disabled = !date;
  if (!date) editor.elements.time.value = '';
  pickers.sync(editor);
  if (editor === form) {
    const day = date && fromDateKey(date);
    const label = day ? `На ${formatDay(day, day.getFullYear() !== new Date().getFullYear())}` : 'Запланировать';
    if (planLabel.textContent !== label) {
      planLabel.textContent = label;
      animatePanelEntry(planLabel, reducedMotion, { duration: briefDuration });
    }
    return;
  }

  const hasPlan = Boolean(date || estimate || icon);
  editorTabs[1].toggleAttribute('data-populated', hasPlan);
  editorTabs[1].setAttribute('aria-label', hasPlan ? 'План, есть детали' : 'План');
}

function buildIconOptions(options) {
  for (const [value, name] of [['', 'Без иконки'], ...Object.entries(TASK_ICONS)]) {
    const option = document.createElement('label');
    const radio = document.createElement('input');
    const box = document.createElement('span');
    const glyph = document.createElement('span');
    const label = document.createElement('span');

    option.className = 'icon-option';
    option.title = name;
    radio.type = 'radio';
    radio.name = 'icon';
    radio.value = value;
    radio.defaultChecked = value === '';
    box.className = 'icon-option__box';
    box.setAttribute('aria-hidden', 'true');
    glyph.className = 'task-glyph';
    glyph.dataset.icon = value || 'none';
    box.append(glyph);
    label.className = 'visually-hidden';
    label.textContent = name;
    option.append(radio, box, label);
    options.append(option);
  }
}

function playCheckedFeedback(row) {
  row.classList.remove('task--just-done');
  void row.offsetWidth;
  row.classList.add('task--just-done');
}

function hideUndo() {
  const hadFocus = undoToast.contains(document.activeElement);
  undoDisclosure.setOpen(false);
  deletedTask = null;
  if (hadFocus) input.focus();
}

function focusNeighbor(row, control) {
  if (!row.contains(document.activeElement)) return;
  const activeRows = Array.from(list.querySelectorAll('.task:not([inert])'));
  const index = activeRows.indexOf(row);
  const neighbor = activeRows[index + 1] ?? activeRows[index - 1];
  (neighbor?.querySelector(control) ?? listOptionsToggle).focus({ preventScroll: true });
}

function findRow(id) {
  return list.querySelector('.task[data-id="' + CSS.escape(id) + '"]:not([inert])');
}

function removeRow(row, { delay = 0 } = {}) {
  const group = row.closest('.task-group');
  function finish() {
    if (!row.isConnected) return;
    resizePanel(dayResults, () => {
      row.remove();
      if (group && !group.querySelector('.task:not([inert])')) group.remove();
      updateListVisibility({ animateEmpty: false });
      if (list.hidden) animatePanelEntry(empty, reducedMotion, { duration: stateDuration });
    }, reducedMotion);
  }

  if (reducedMotion.matches) {
    finish();
    return;
  }

  row.inert = true;
  row.classList.remove('task--new');
  row.classList.add('task--leaving');
  const subject = group && !group.querySelector('.task:not([inert])') ? group : row;
  subject.inert = true;
  const animation = subject.animate(
    [
      { height: subject.getBoundingClientRect().height + 'px', marginTop: getComputedStyle(subject).marginTop, opacity: 1, overflow: 'clip' },
      { height: '0px', marginTop: '0px', opacity: 0, overflow: 'clip' },
    ],
    { duration: stateDuration, delay, easing, fill: 'both' },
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
    flushPendingWrites(window.localStorage);
  } catch {
    showStorageError();
  }
}

function flushPendingWrites(storage) {
  while (pendingWrites.length) {
    pendingWrites[0](storage);
    pendingWrites.shift();
  }
  storageDisclosure.setOpen(false);
  storageAnnouncement.textContent = '';
}

function showStorageError() {
  storageAnnouncement.textContent = storageMessage.textContent;
  storageDisclosure.setOpen(true);
}

function showCelebration(count, preview = false) {
  if (celebration.open) return;
  celebrationHeading.textContent = preview ? 'Финал с Рыжиком' : 'Все задачи выполнены';
  celebrationCount.hidden = preview;
  celebrationCount.textContent = count + ' из ' + count;
  const finaleLines = ['Можно и чай.', 'До завтра, список.', 'Галочек хватит на сегодня.'];
  celebrationLine.textContent = preview ? 'Так я радуюсь последней галочке.' :
    count === 1 ? 'Первую галочку обвожу дважды.' : finaleLines[count % finaleLines.length];
  if (!reducedMotion.matches) {
    const spread = Math.min(window.innerWidth, window.innerHeight);
    const flecks = 12;
    const pieces = Array.from({ length: flecks }, (_, index) => {
      const piece = document.createElement('span');
      const angle = index * Math.PI * 2 / flecks + (index % 2 ? 0.06 : -0.07);
      const distance = spread * (0.17 + (index % 4) * 0.035);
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
    { title: 'Проверить мобильную версию', date: dateKey(today), time: '10:30', estimate: 25, icon: 'flag' },
    { title: 'Разобрать заметки после встречи', date: dateKey(today), time: '13:15', estimate: 30, icon: 'note' },
    { title: 'Отправить макет на согласование', date: dateKey(plusDays(today, 1)), time: '11:00', estimate: 20 },
    { title: 'Собрать вопросы к созвону', estimate: 15, icon: 'spark' },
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
