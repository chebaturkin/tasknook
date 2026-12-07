import assert from 'node:assert/strict';
import test from 'node:test';
import { addTask, hasImportedTemplate, loadTasks, removeSavedTask, saveNewTask, saveTaskDetails, saveTaskDone, saveTemplate, STORAGE_PREFIX } from '../src/js/tasks.mjs';
import { readTemplateId, templateLink, TEMPLATE_IDS } from '../src/js/templates.mjs';

function storageFixture() {
  const entries = new Map();
  return {
    get length() { return entries.size; },
    key: (index) => [...entries.keys()][index] ?? null,
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: (key) => entries.delete(key),
  };
}

const now = new Date(2026, 11, 4, 17);
const [week, trip] = TEMPLATE_IDS;

test('only known plan IDs appear in links, with no inherited query values or Telegram session data', () => {
  const url = new URL('http://127.0.0.1:8000/tasknook/?example=1&draft=private#tgWebAppData=secret');
  assert.equal(templateLink(week, url), `http://127.0.0.1:8000/tasknook/?plan=${week}`);
  assert.equal(templateLink('secret', url), null);
  assert.equal(templateLink(trip, 'https://chebaturkin.github.io/tasknook/', true), `https://t.me/TaskNookBot?startapp=${trip}`);
  assert.equal(templateLink(trip, url, true), `http://127.0.0.1:8000/tasknook/?plan=${trip}`);
});

test('web and Telegram previews only resolve known, unambiguous templates', () => {
  const from = (params) => readTemplateId(`https://test.example/?${params}`);
  assert.equal(from(`plan=${week}`), week);
  assert.equal(from(`tgWebAppStartParam=${trip}`), trip);
  assert.equal(from(`plan=${trip}&tgWebAppStartParam=${trip}`), trip);
  assert.equal(from(`plan=${week}&tgWebAppStartParam=${trip}`), null);
  assert.equal(from(`plan=${week}&plan=${trip}`), null);
  assert.equal(from('plan=__proto__'), null);
});

test('accepting a plan is a single write, keeps existing tasks, and reuses the same stored rows on later accepts', () => {
  const storage = storageFixture();
  const [personal] = addTask([], 'Личный черновик');
  saveNewTask(storage, personal);
  const first = saveTemplate(storage, week, now);
  assert.equal(first.length, 3);
  assert.equal(storage.length, 2);
  assert.equal(first[0].date, '2026-12-04');
  assert.equal(first.at(-1).date, '2026-12-05');
  assert.deepEqual(saveTemplate(storage, week, new Date(2026, 11, 9)), []);
  assert.deepEqual(loadTasks(storage).filter((task) => task.id !== personal.id), first);
  assert.equal(loadTasks(storage).find((task) => task.id === personal.id).title, personal.title);
});

test('an imported task keeps edits, checkmarks, deletion and undo across reloads without resurrecting on repeat acceptance', () => {
  const storage = storageFixture();
  const [first, second] = saveTemplate(storage, trip, now);
  const edited = { ...first, title: 'Проверить билет на поезд', done: true };
  saveTaskDetails(storage, edited);
  saveTaskDone(storage, edited.id, true);
  assert.deepEqual(loadTasks(storage)[0], edited);
  removeSavedTask(storage, edited.id);
  saveTaskDone(storage, edited.id, true);
  assert.equal(loadTasks(storage)[0].id, second.id);
  assert.deepEqual(saveTemplate(storage, trip, now), []);
  assert.equal(loadTasks(storage).length, 2);
  saveNewTask(storage, edited);
  saveTaskDetails(storage, edited);
  saveTaskDone(storage, edited.id, true);
  assert.deepEqual(loadTasks(storage)[0], edited);
});

test('a rejected write leaves the template and all personal task records untouched', () => {
  const storage = storageFixture();
  const [task] = addTask([], 'Обычная задача');
  saveNewTask(storage, task);
  const setItem = storage.setItem;
  storage.setItem = () => { throw new Error('Storage quota'); };
  assert.throws(() => saveTemplate(storage, week, now), /Storage quota/);
  assert.deepEqual(loadTasks(storage), [task]);
  assert.equal(hasImportedTemplate(storage, week), false);
  storage.setItem = setItem;
  assert.equal(saveTemplate(storage, week, now).length, 3);
});

test('a legacy task still loads beside a saved plan and unchecked imports have ordinary task fields', () => {
  const storage = storageFixture();
  storage.setItem(`${STORAGE_PREFIX}task:legacy`, JSON.stringify({ title: 'Старая задача', createdAt: 1 }));
  const [task] = saveTemplate(storage, trip, now);
  assert.deepEqual({ time: task.time, done: task.done, estimate: task.estimate, notes: task.notes }, {
    time: '', done: false, estimate: null, notes: '',
  });
  assert.equal(loadTasks(storage).at(-1).id, 'legacy');
});
