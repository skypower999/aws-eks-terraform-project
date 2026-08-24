// ---------------------------------------------------------------------------
// api.js - every call to the backend lives here, nowhere else.
//
// Why one file? Because when the API address changes (localhost -> Docker ->
// Ingress URL), you edit ONE place.
// ---------------------------------------------------------------------------

// How the base URL is decided:
//
//   Local dev  -> '' (empty). Calls go to /api/tasks on the Vite dev server,
//                 which proxies them to the backend. See vite.config.js.
//   Kubernetes -> also '' , because the Ingress serves the UI at / and the
//                 API at /api on the SAME hostname. Same-origin, no CORS.
//
// VITE_API_BASE_URL is an escape hatch for the case where the API really is
// on a different host.
//
// IMPORTANT - a classic mistake:
//   Vite replaces import.meta.env.VITE_* at BUILD time, not at run time.
//   The value gets baked into the JavaScript file. So you CANNOT change it
//   later with a Kubernetes environment variable - the container is just
//   nginx serving static files; there is no Node process to read env vars.
//
//   Options if you need runtime config for a frontend:
//     a) same-origin paths, like we do here  <- simplest, best
//     b) fetch a /config.json at page load
//     c) build a different image per environment (avoid - defeats "build once,
//        deploy everywhere")
//
//   This is a very good interview answer.
const BASE = import.meta.env.VITE_API_BASE_URL || '';

async function request(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!response.ok) {
    // Try to read the API's error message; fall back to the status code.
    let message = `HTTP ${response.status}`;
    try {
      const body = await response.json();
      if (body?.error) message = body.error;
    } catch {
      /* response had no JSON body - keep the status message */
    }
    throw new Error(message);
  }

  // 204 No Content has an empty body - calling .json() on it would throw.
  if (response.status === 204) return null;

  return response.json();
}

export const api = {
  listTasks: () => request('/api/tasks'),
  createTask: (title) => request('/api/tasks', { method: 'POST', body: JSON.stringify({ title }) }),
  toggleTask: (id) => request(`/api/tasks/${id}`, { method: 'PATCH' }),
  deleteTask: (id) => request(`/api/tasks/${id}`, { method: 'DELETE' }),
  getInfo: () => request('/api/info'),
};
