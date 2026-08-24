// ---------------------------------------------------------------------------
// store.js
//
// An in-memory list of tasks. No database yet - on purpose.
//
// IMPORTANT LESSON, and a very common interview question:
//   This data lives in the process memory. If the Pod restarts, it is gone.
//   If you run 3 replicas, each Pod has its OWN list, so refreshing the page
//   may show different data depending on which Pod answered.
//
//   That is what "stateless" really means: the app keeps no state that
//   matters. Real state belongs OUTSIDE the Pod - in a database (RDS),
//   a cache (ElastiCache), or object storage (S3).
//
//   We will feel this problem for real in Phase 5 when we scale to 3 replicas.
//   Feeling the problem is the point. Then we fix it later.
// ---------------------------------------------------------------------------

let nextId = 4;

let tasks = [
  { id: 1, title: 'Learn Docker basics', done: true, createdAt: new Date().toISOString() },
  { id: 2, title: 'Understand Pods and Deployments', done: false, createdAt: new Date().toISOString() },
  { id: 3, title: 'Create an EKS cluster with Terraform', done: false, createdAt: new Date().toISOString() },
];

export function listTasks() {
  return tasks;
}

export function getTask(id) {
  return tasks.find((t) => t.id === id);
}

export function createTask(title) {
  const task = {
    id: nextId++,
    title,
    done: false,
    createdAt: new Date().toISOString(),
  };
  tasks.push(task);
  return task;
}

export function toggleTask(id) {
  const task = getTask(id);
  if (!task) return undefined;
  task.done = !task.done;
  return task;
}

export function deleteTask(id) {
  const index = tasks.findIndex((t) => t.id === id);
  if (index === -1) return false;
  tasks.splice(index, 1);
  return true;
}
