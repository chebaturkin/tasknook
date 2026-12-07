import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addTask, deleteTask, editTask, groupTasksByDate, loadTasks, removeSavedTask, restoreTask, saveNewTask,
  saveTaskDetails, saveTaskDone, selectTasks, setTaskDone, STORAGE_PREFIX,
} from '../src/js/tasks.mjs';

function createStorage() {
  const entries = new Map();
  return {
    get length() { return entries.size; },
    key: (index) => Array.from(entries.keys())[index] ?? null,
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: (key) => entries.delete(key),
  };
}

test('the previous date range excludes today, future dates and undated tasks', () => {
  const entries = [
    ['план из декабря', '2026-12-31', false],
    ['план выполнен', '2026-12-31', true],
    ['другая задача', '2026-12-30', false],
    ['план на сегодня', '2027-01-01', false],
    ['план на завтра', '2027-01-02', false],
    ['план без даты', '', false],
  ].map(([title, date, done], index) => ({ id: String(index), createdAt: index, title, date, done }));

  assert.deepEqual(
    selectTasks(entries, { before: '2027-01-01', status: 'open', query: 'план' }).map(({ title }) => title),
    ['план из декабря'],
  );
});

test('adding a task trims its title and ignores blank input', () => {
  const tasks = addTask([], '  Написать ответ  ');
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].title, 'Написать ответ');
  assert.equal(tasks[0].done, false);
  assert.deepEqual(addTask(tasks, '    '), tasks);
});

test('same title can belong to distinct tasks', () => {
  const tasks = addTask(addTask([], 'Позвонить'), 'Позвонить');
  assert.notEqual(tasks[0].id, tasks[1].id);
  const updated = setTaskDone(tasks, tasks[0].id, true);
  assert.deepEqual(updated.map((task) => task.done), [true, false]);
  assert.equal(setTaskDone(updated, tasks[0].id, false)[0].done, false);
  assert.deepEqual(deleteTask(updated, tasks[0].id), [tasks[1]]);
});

test('a fresh load restores the list, completion and deletions', () => {
  const storage = createStorage();
  assert.deepEqual(loadTasks(storage), []);

  const tasks = addTask(addTask([], 'Оставить'), 'Удалить');
  const updated = setTaskDone(tasks, tasks[1].id, true);
  for (const task of updated) saveNewTask(storage, task);
  saveTaskDone(storage, updated[1].id, true);
  assert.deepEqual(loadTasks(storage), updated);

  removeSavedTask(storage, tasks[0].id);
  assert.deepEqual(loadTasks(storage), [updated[1]]);

  removeSavedTask(storage, updated[1].id);
  saveTaskDone(storage, updated[1].id, true);
  assert.deepEqual(loadTasks(storage), []);
});

test('optional scheduling, editing and undo preserve completion and order', () => {
  const first = addTask([], 'Первая', { date: '2026-12-03', time: '14:30', estimate: '25' });
  const tasks = addTask(first, 'Вторая');
  const id = first[0].id;
  assert.deepEqual(
    { date: first[0].date, time: first[0].time, estimate: first[0].estimate },
    { date: '2026-12-03', time: '14:30', estimate: 25 },
  );
  assert.equal(tasks[0].estimate, null);
  const updated = editTask(setTaskDone(tasks, id, true), id, { title: 'Новый заголовок', time: '09:00' });
  assert.equal(updated[1].title, 'Новый заголовок');
  assert.equal(updated[1].time, '');
  assert.equal(updated[1].done, true);
  assert.deepEqual(restoreTask(deleteTask(updated, id), updated[1]), updated);
});

test('combines day, status and text filters and keeps undated tasks last in schedule order', () => {
  let tasks = addTask([], 'Заметки без даты');
  tasks = addTask(tasks, 'Разобрать заметки', { date: '2026-12-03', time: '09:30', estimate: 40 });
  tasks = addTask(tasks, 'Созвон', { date: '2026-12-03', time: '10:00', estimate: 15 });
  const titles = (options) => selectTasks(tasks, options).map((task) => task.title);
  assert.deepEqual(titles({ sort: 'schedule' }), ['Разобрать заметки', 'Созвон', 'Заметки без даты']);
  assert.deepEqual(titles({ sort: 'duration' }), ['Созвон', 'Разобрать заметки', 'Заметки без даты']);
  assert.deepEqual(titles({ date: '2026-12-03', query: ' ЗАМЕТКИ ' }), ['Разобрать заметки']);
  tasks = setTaskDone(tasks, tasks[0].id, true);
  assert.deepEqual(titles({ status: 'done' }), ['Созвон']);
});

test('loads older tasks and applies saved edits without recreating a deleted task', () => {
  const storage = createStorage();
  storage.setItem(`${STORAGE_PREFIX}task:legacy`, JSON.stringify({ title: 'Старая задача', createdAt: 1 }));
  assert.equal(loadTasks(storage)[0].estimate, null);
  const updated = editTask(loadTasks(storage), 'legacy', { title: 'Новая задача', date: '2026-12-04' })[0];
  saveTaskDetails(storage, updated);
  assert.deepEqual(loadTasks(storage), [updated]);
  removeSavedTask(storage, 'legacy');
  saveTaskDetails(storage, updated);
  assert.deepEqual(loadTasks(storage), []);
});

test('optional task icons survive reload and can be changed or removed', () => {
  const storage = createStorage();
  const tasks = addTask([], 'Собрать идеи', { icon: 'spark' });
  const [task] = tasks;
  assert.equal(task.icon, 'spark');
  saveNewTask(storage, task);
  assert.equal(loadTasks(storage)[0].icon, 'spark');

  const [updated] = editTask(tasks, task.id, { ...task, icon: 'note' });
  saveTaskDetails(storage, updated);
  assert.equal(loadTasks(storage)[0].icon, 'note');
  const [cleared] = editTask(tasks, task.id, { ...task, icon: '' });
  saveTaskDetails(storage, cleared);
  assert.equal(loadTasks(storage)[0].icon, '');
  assert.equal(addTask([], 'Ввести название', { icon: 'unavailable' })[0].icon, '');
});

test('date groups stay in calendar order and keep the selected order inside each day', () => {
  let tasks = addTask([], 'Без даты');
  tasks = addTask(tasks, 'Вечер', { date: '2026-12-03', time: '18:00' });
  tasks = addTask(tasks, 'Утро', { date: '2026-12-03', time: '09:00' });
  tasks = addTask(tasks, 'Завтра', { date: '2026-12-04' });
  const grouped = groupTasksByDate(selectTasks(tasks, { sort: 'newest' }));
  assert.deepEqual(grouped.map(([day, entries]) => [day, entries.map(({ title }) => title)]), [
    ['2026-12-03', ['Утро', 'Вечер']],
    ['2026-12-04', ['Завтра']],
    ['', ['Без даты']],
  ]);
});

test('notes are optional, editable and keep line breaks after reloading', () => {
  const storage = createStorage();
  const tasks = addTask([], 'Собрать вопросы');
  saveNewTask(storage, tasks[0]);
  assert.equal(loadTasks(storage)[0].notes, '');

  const [updated] = editTask(tasks, tasks[0].id, { ...tasks[0], notes: '  Вопрос первый\nВопрос второй  ' });
  saveTaskDetails(storage, updated);
  assert.equal(loadTasks(storage)[0].notes, 'Вопрос первый\nВопрос второй');
});
