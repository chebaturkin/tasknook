export const STORAGE_PREFIX = 'chebaturkin.todo-list.v1:';
export const TASK_ICONS = Object.freeze({ note: 'Заметка', spark: 'Идея', cup: 'Пауза', flag: 'Цель' });
const TASK_PREFIX = `${STORAGE_PREFIX}task:`;
const DONE_PREFIX = `${STORAGE_PREFIX}done:`;
const DETAILS_PREFIX = `${STORAGE_PREFIX}details:`;

export function addTask(tasks, input, plan = {}) {
  const title = input.trim();
  if (!title) return tasks;

  const createdAt = Math.max(Date.now(), (tasks[0]?.createdAt ?? 0) + 1);
  return [{ id: crypto.randomUUID(), title, createdAt, done: false, ...normalizePlan(plan) }, ...tasks];
}

export function setTaskDone(tasks, id, done) {
  return tasks.map((task) => (task.id === id ? { ...task, done } : task));
}

export function deleteTask(tasks, id) {
  return tasks.filter((task) => task.id !== id);
}

export function editTask(tasks, id, { title, ...plan }) {
  const name = title.trim();
  if (!name) return tasks;

  return tasks.map((task) => (
    task.id === id ? { ...task, title: name, ...normalizePlan(plan) } : task
  ));
}

export function restoreTask(tasks, task) {
  if (tasks.some(({ id }) => id === task.id)) return tasks;
  return [...tasks, task].sort(compareNewest);
}

export function selectTasks(tasks, { status = 'all', date = '', query = '', sort = 'newest' } = {}) {
  const search = query.trim().toLocaleLowerCase('ru');
  const visible = tasks.filter((task) =>
    (status === 'all' || task.done === (status === 'done')) &&
    (!date || task.date === date) &&
    (!search || task.title.toLocaleLowerCase('ru').includes(search)),
  );

  if (sort === 'schedule') {
    return visible.sort((a, b) =>
      (a.date || '9999-12-32').localeCompare(b.date || '9999-12-32') ||
      (a.time || '24:00').localeCompare(b.time || '24:00') ||
      compareNewest(a, b),
    );
  }
  if (sort === 'duration') {
    return visible.sort((a, b) =>
      (a.estimate ?? Infinity) - (b.estimate ?? Infinity) || compareNewest(a, b),
    );
  }
  return visible.sort(compareNewest);
}

export function groupTasksByDate(tasks) {
  const groups = new Map();
  for (const task of tasks) {
    if (!groups.has(task.date)) groups.set(task.date, []);
    groups.get(task.date).push(task);
  }
  return [...groups].sort(([first], [second]) =>
    (first || '9999-12-32').localeCompare(second || '9999-12-32'),
  );
}

export function loadTasks(storage) {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  const tasks = [];

  for (const key of keys) {
    if (!key?.startsWith(TASK_PREFIX)) continue;

    const task = parseRecord(storage.getItem(key));
    if (typeof task?.title !== 'string' || !Number.isFinite(task.createdAt)) continue;
    const id = key.slice(TASK_PREFIX.length);
    const done = storage.getItem(`${DONE_PREFIX}${id}`) === '1';
    const edit = parseRecord(storage.getItem(`${DETAILS_PREFIX}${id}`));
    const details = typeof edit?.title === 'string' ? edit : task;
    tasks.push({ id, title: details.title, createdAt: task.createdAt, done, ...normalizePlan(details) });
  }

  return tasks.sort(compareNewest);
}

// Each task has its own record. A completion write cannot recreate a deleted task.
export function saveNewTask(storage, { id, title, createdAt, date, time, estimate, icon, notes }) {
  storage.setItem(`${TASK_PREFIX}${id}`, JSON.stringify({ title, createdAt, date, time, estimate, icon, notes }));
}

export function saveTaskDetails(storage, { id, title, date, time, estimate, icon, notes }) {
  storage.setItem(`${DETAILS_PREFIX}${id}`, JSON.stringify({ title, date, time, estimate, icon, notes }));
}

export function saveTaskDone(storage, id, done) {
  const key = `${DONE_PREFIX}${id}`;
  if (done) storage.setItem(key, '1');
  else storage.removeItem(key);
}

export function removeSavedTask(storage, id) {
  storage.removeItem(`${TASK_PREFIX}${id}`);
  storage.removeItem(`${DONE_PREFIX}${id}`);
  storage.removeItem(`${DETAILS_PREFIX}${id}`);
}

function compareNewest(a, b) {
  return b.createdAt - a.createdAt || a.id.localeCompare(b.id);
}

function parseRecord(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function normalizePlan({ date, time, estimate, icon, notes }) {
  let day = '';
  if (typeof date === 'string' && date >= '0001-01-01' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const iso = new Date(date + 'T12:00:00Z');
    if (Number.isFinite(iso.getTime()) && iso.toISOString().startsWith(date)) day = date;
  }
  const hour = day && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : '';
  const minutes = Number(estimate);
  return {
    date: day,
    time: hour,
    estimate: Number.isSafeInteger(minutes) && minutes > 0 ? minutes : null,
    icon: Object.hasOwn(TASK_ICONS, icon) ? icon : '',
    notes: typeof notes === 'string' ? notes.trim() : '',
  };
}
