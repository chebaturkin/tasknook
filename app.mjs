import {
  addTask, deleteTask, loadTasks, removeSavedTask, saveNewTask, saveTaskDone, setTaskDone,
  STORAGE_PREFIX,
} from './tasks.mjs';

const form = document.querySelector('#task-form');
const input = document.querySelector('#task-title');
const list = document.querySelector('#task-list');
const template = document.querySelector('#task-template');
const summary = document.querySelector('#task-summary');
const doneCount = document.querySelector('#task-done');
const totalCount = document.querySelector('#task-total');
const progress = document.querySelector('#task-progress');
const empty = document.querySelector('#task-empty');
const announcement = document.querySelector('#task-announcement');
const storageAnnouncement = document.querySelector('#storage-announcement');
const storageMessage = document.querySelector('#storage-message');
const storageNote = document.querySelector('#storage-note');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let tasks = [];
const pendingWrites = [];

refreshFromStorage();
updateSummary();
updateEmptyState();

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

  form.reset();
  input.focus();

  refreshFromStorage();
  const nextTasks = addTask(tasks, title);
  const task = nextTasks[0];
  updateTasks(nextTasks, (storage) => saveNewTask(storage, task));
  const row = buildRow(task);
  row.classList.add('task--new');
  list.prepend(row);
  updateEmptyState();
  announcement.textContent = `Задача «${task.title}» добавлена.`;
});

input.addEventListener('input', () => input.setCustomValidity(''));

list.addEventListener('change', (event) => {
  const checkbox = event.target;
  if (!checkbox.matches('.task__toggle')) return;

  const { id } = checkbox.closest('.task').dataset;
  const { checked } = checkbox;

  refreshFromStorage();
  const row = findRow(id);
  if (!row) return;

  row.querySelector('.task__toggle').checked = checked;
  updateTasks(setTaskDone(tasks, id, checked), (storage) => saveTaskDone(storage, id, checked));
});

list.addEventListener('click', (event) => {
  const button = event.target.closest('.task__delete');
  if (!button) return;

  const { id } = button.closest('.task').dataset;
  refreshFromStorage();
  const row = findRow(id);
  const task = tasks.find((item) => item.id === id);
  if (!row || !task) return;

  if (row.contains(document.activeElement)) {
    const activeRows = Array.from(list.querySelectorAll('.task:not([inert])'));
    const index = activeRows.indexOf(row);
    const neighbor = activeRows[index + 1] ?? activeRows[index - 1];
    (neighbor?.querySelector('.task__delete') ?? input).focus();
  }

  updateTasks(deleteTask(tasks, id), (storage) => removeSavedTask(storage, id));
  removeRow(row);
  announcement.textContent = `Задача «${task.title}» удалена.`;
});

function findRow(id) {
  return list.querySelector(`.task[data-id="${CSS.escape(id)}"]:not([inert])`);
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

  const focused = document.activeElement;
  const focusedRow = focused?.closest('.task');
  tasks = saved;
  list.replaceChildren(...tasks.map(buildRow));
  updateSummary();
  updateEmptyState();

  if (focusedRow) {
    const control = focused.matches('.task__toggle') ? '.task__toggle' : '.task__delete';
    const row = findRow(focusedRow.dataset.id);
    (row?.querySelector(control) ?? input).focus();
  }
}

function buildRow(task) {
  const row = template.content.firstElementChild.cloneNode(true);
  row.dataset.id = task.id;
  row.querySelector('.task__toggle').checked = task.done;
  row.querySelector('.task__title').textContent = task.title;
  row.querySelector('.task__delete').setAttribute('aria-label', `Удалить задачу «${task.title}»`);
  return row;
}

function updateTasks(nextTasks, write) {
  tasks = nextTasks;
  pendingWrites.push(write);

  try {
    const storage = window.localStorage;
    while (pendingWrites.length) {
      pendingWrites[0](storage);
      pendingWrites.shift();
    }
    storageMessage.hidden = true;
    storageAnnouncement.textContent = '';
    storageNote.hidden = false;
  } catch {
    showStorageError();
  }
  updateSummary();
}

function updateSummary() {
  const done = tasks.filter((task) => task.done).length;
  doneCount.textContent = done;
  totalCount.textContent = tasks.length;
  summary.textContent = `${done} из ${tasks.length} задач`;
  const percent = tasks.length ? (done / tasks.length) * 100 : 0;
  progress.style.setProperty('--progress', `${percent}%`);
}

function updateEmptyState() {
  const hasRows = list.childElementCount > 0;
  empty.hidden = hasRows;
  list.hidden = !hasRows;
}

function removeRow(row) {
  function finish() {
    row.remove();
    updateEmptyState();
  }

  if (reducedMotion.matches) {
    finish();
    return;
  }

  row.inert = true;
  row.classList.remove('task--new');
  row.classList.add('task--leaving');
  const height = row.getBoundingClientRect().height;
  const animation = row.animate(
    [
      { height: `${height}px`, opacity: 1 },
      { height: '0px', opacity: 0 },
    ],
    { duration: 190, easing: 'cubic-bezier(0.35, 0, 0.25, 1)', fill: 'forwards' },
  );
  animation.finished.then(finish, finish);
}

function showStorageError() {
  storageAnnouncement.textContent = storageMessage.textContent;
  storageMessage.hidden = false;
  storageNote.hidden = true;
}
