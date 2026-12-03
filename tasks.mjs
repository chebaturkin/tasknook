export const STORAGE_PREFIX = 'chebaturkin.todo-list.v1:';
const TASK_PREFIX = `${STORAGE_PREFIX}task:`;
const DONE_PREFIX = `${STORAGE_PREFIX}done:`;

export function addTask(tasks, input) {
  const title = input.trim();
  if (!title) return tasks;

  const createdAt = Math.max(Date.now(), (tasks[0]?.createdAt ?? 0) + 1);
  return [{ id: crypto.randomUUID(), title, createdAt, done: false }, ...tasks];
}

export function setTaskDone(tasks, id, done) {
  return tasks.map((task) => (task.id === id ? { ...task, done } : task));
}

export function deleteTask(tasks, id) {
  return tasks.filter((task) => task.id !== id);
}

export function loadTasks(storage) {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  const tasks = [];

  for (const key of keys) {
    if (!key?.startsWith(TASK_PREFIX)) continue;

    const saved = storage.getItem(key);
    if (!saved) continue;
    let task;
    try {
      task = JSON.parse(saved);
    } catch {
      continue;
    }

    if (typeof task?.title !== 'string' || !Number.isFinite(task.createdAt)) continue;
    const id = key.slice(TASK_PREFIX.length);
    const done = storage.getItem(`${DONE_PREFIX}${id}`) === '1';
    tasks.push({ id, title: task.title, createdAt: task.createdAt, done });
  }

  return tasks.sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}

// Each task has its own record. A completion write cannot recreate a deleted task.
export function saveNewTask(storage, { id, title, createdAt }) {
  storage.setItem(`${TASK_PREFIX}${id}`, JSON.stringify({ title, createdAt }));
}

export function saveTaskDone(storage, id, done) {
  const key = `${DONE_PREFIX}${id}`;
  if (done) storage.setItem(key, '1');
  else storage.removeItem(key);
}

export function removeSavedTask(storage, id) {
  storage.removeItem(`${TASK_PREFIX}${id}`);
  storage.removeItem(`${DONE_PREFIX}${id}`);
}
