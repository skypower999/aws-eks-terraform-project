// ---------------------------------------------------------------------------
// tasks.js - the actual REST API
//
// REST in one table:
//   GET    /api/tasks       read the whole list
//   POST   /api/tasks       create one
//   PATCH  /api/tasks/:id   partially update one (here: flip done)
//   DELETE /api/tasks/:id   remove one
//
// The ":id" part is a URL parameter. Express puts it in req.params.id,
// always as a STRING - which is why we call Number() on it.
// ---------------------------------------------------------------------------

import { Router } from 'express';
import * as store from '../store.js';

export const tasksRouter = Router();

// GET /api/tasks
tasksRouter.get('/', (req, res) => {
  res.json(store.listTasks());
});

// POST /api/tasks   body: { "title": "something" }
tasksRouter.post('/', (req, res) => {
  const title = (req.body?.title ?? '').trim();

  // Always validate input. Returning 400 with a clear message is the
  // difference between a debuggable API and a mystery.
  if (!title) {
    return res.status(400).json({ error: 'title is required' });
  }
  if (title.length > 200) {
    return res.status(400).json({ error: 'title must be 200 characters or fewer' });
  }

  const task = store.createTask(title);
  res.status(201).json(task); // 201 = Created
});

// PATCH /api/tasks/:id
tasksRouter.patch('/:id', (req, res) => {
  const task = store.toggleTask(Number(req.params.id));
  if (!task) {
    return res.status(404).json({ error: 'task not found' });
  }
  res.json(task);
});

// DELETE /api/tasks/:id
tasksRouter.delete('/:id', (req, res) => {
  const removed = store.deleteTask(Number(req.params.id));
  if (!removed) {
    return res.status(404).json({ error: 'task not found' });
  }
  res.status(204).send(); // 204 = No Content (success, nothing to return)
});
