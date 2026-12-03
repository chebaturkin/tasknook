import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addTask, deleteTask, loadTasks, removeSavedTask, saveNewTask, saveTaskDone, setTaskDone,
} from '../tasks.mjs';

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
