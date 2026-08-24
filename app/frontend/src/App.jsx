// ---------------------------------------------------------------------------
// App.jsx - the whole user interface.
//
// A React component is just a function that returns markup (JSX).
// React calls this function again whenever the data changes, and updates
// only the parts of the page that actually differ.
//
// Two hooks are used here:
//   useState  - a value the component remembers between redraws
//   useEffect - code that runs after the component appears on screen
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react';
import { api } from './api.js';

export default function App() {
  // const [value, setValue] = useState(initialValue)
  // Calling setValue(...) tells React "this changed, redraw".
  const [tasks, setTasks] = useState([]);
  const [title, setTitle] = useState('');
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  // Load everything once, when the page first opens.
  // The empty [] at the end means "run once, not on every redraw".
  useEffect(() => {
    refresh();
  }, []);

  async function refresh() {
    try {
      // Promise.all runs both requests at the same time instead of one
      // after the other. Small thing, but it is the right habit.
      const [taskList, serverInfo] = await Promise.all([api.listTasks(), api.getInfo()]);
      setTasks(taskList);
      setInfo(serverInfo);
      setError(null);
    } catch (err) {
      // If this fires, the backend is not reachable. That is a real signal:
      // check that the API is running on port 3000.
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleAdd(event) {
    event.preventDefault(); // stop the browser from reloading the page
    const trimmed = title.trim();
    if (!trimmed) return;

    try {
      const created = await api.createTask(trimmed);
      setTasks([...tasks, created]); // new array, not tasks.push()
      setTitle('');
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggle(id) {
    try {
      const updated = await api.toggleTask(id);
      setTasks(tasks.map((t) => (t.id === id ? updated : t)));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(id) {
    try {
      await api.deleteTask(id);
      setTasks(tasks.filter((t) => t.id !== id));
    } catch (err) {
      setError(err.message);
    }
  }

  const remaining = tasks.filter((t) => !t.done).length;

  return (
    <div className="page">
      <header className="header">
        <h1>Task Tracker</h1>
        <p className="subtitle">Practice-EKS &middot; laptop &rarr; Docker &rarr; EKS</p>
      </header>

      {/* {condition && <thing/>} means "show this only if condition is true" */}
      {error && (
        <div className="banner banner-error">
          <strong>Cannot reach the API:</strong> {error}
          <button onClick={refresh}>Retry</button>
        </div>
      )}

      <form className="add-form" onSubmit={handleAdd}>
        <input
          type="text"
          placeholder="What needs to be done?"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
        />
        <button type="submit">Add</button>
      </form>

      {loading ? (
        <p className="muted">Loading&hellip;</p>
      ) : (
        <ul className="task-list">
          {/* .map() turns each task object into a <li>.
              The `key` tells React which item is which when the list changes. */}
          {tasks.map((task) => (
            <li key={task.id} className={task.done ? 'task done' : 'task'}>
              <label>
                <input type="checkbox" checked={task.done} onChange={() => handleToggle(task.id)} />
                <span>{task.title}</span>
              </label>
              <button className="delete" onClick={() => handleDelete(task.id)} aria-label="Delete task">
                &times;
              </button>
            </li>
          ))}
          {tasks.length === 0 && <li className="muted">No tasks yet.</li>}
        </ul>
      )}

      <p className="muted count">{remaining} remaining of {tasks.length}</p>

      {/*
        The footer is the most useful part of this app for learning.
        `instance` is the hostname of the process that answered.
        With 3 replicas in Kubernetes, hit Refresh a few times and watch it
        change - that is the Service load balancing in front of your eyes.
      */}
      {info && (
        <footer className="footer">
          <span>served by <code>{info.instance}</code></span>
          <span>env <code>{info.environment}</code></span>
          <span>v<code>{info.version}</code></span>
          <span>up {info.uptimeSeconds}s</span>
          <button onClick={refresh}>Refresh</button>
        </footer>
      )}
    </div>
  );
}
