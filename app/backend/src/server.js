// ---------------------------------------------------------------------------
// server.js - the entry point. `npm start` runs this file.
//
// Read it top to bottom; it is the map of the whole backend.
// ---------------------------------------------------------------------------

import express from 'express';
import cors from 'cors';

import { config } from './config.js';
import { healthRouter } from './routes/health.js';
import { tasksRouter } from './routes/tasks.js';

const app = express();

// --- Middleware -------------------------------------------------------------
// Middleware is a function that runs on EVERY request before your route does.
// Order matters; they run top to bottom.

// 1. Parse JSON request bodies into req.body. Without this, req.body is undefined.
app.use(express.json());

// 2. CORS. A browser refuses to let a page on http://localhost:5173 call an API
//    on http://localhost:3000 unless the API says it is allowed. This header
//    is that permission.
//
//    In Phase 6 we put the frontend and the API behind ONE Ingress, so both are
//    on the same origin and CORS stops being needed at all. That is the
//    cleaner production answer - worth saying in an interview.
app.use(cors({ origin: config.corsOrigin }));

// 3. A tiny request logger, so we can see traffic in `kubectl logs`.
//    Logs go to STDOUT, never to a file. In Kubernetes, the container runtime
//    collects stdout/stderr. Writing to a file inside a Pod means the logs
//    disappear when the Pod dies. (Twelve-Factor App, factor XI.)
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    console.log(
      JSON.stringify({
        ts: new Date().toISOString(),
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Date.now() - start,
        instance: config.instanceId,
      })
    );
  });
  next(); // hand control to the next middleware / route
});

// --- Routes -----------------------------------------------------------------
app.use(healthRouter);                // /healthz, /readyz, /api/info
app.use('/api/tasks', tasksRouter);   // /api/tasks/...

// Anything that matched nothing above.
app.use((req, res) => {
  res.status(404).json({ error: 'not found', path: req.originalUrl });
});

// Error handler. Express knows this is one because it takes FOUR arguments.
app.use((err, req, res, next) => {
  console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', message: err.message }));
  res.status(500).json({ error: 'internal server error' });
});

// --- Start ------------------------------------------------------------------
// Listen on 0.0.0.0, not 127.0.0.1.
//
// 127.0.0.1 means "only accept connections from inside this container".
// Kubernetes health probes and Service traffic arrive from OUTSIDE the
// container's loopback, so they would be refused. This single mistake causes a
// lot of "my Pod is running but the probe fails" tickets.
const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`task-api listening on 0.0.0.0:${config.port}  env=${config.appEnv}  instance=${config.instanceId}`);
});

// --- Graceful shutdown ------------------------------------------------------
// When Kubernetes deletes a Pod it sends SIGTERM, waits up to
// terminationGracePeriodSeconds (default 30), then sends SIGKILL.
//
// If you ignore SIGTERM, in-flight requests are cut off and users see errors
// during every deployment. Handling it means: stop accepting new connections,
// let the current ones finish, then exit.
//
// Node does NOT do this for you. You must write it. Interviewers like this one.
function shutdown(signal) {
  console.log(`received ${signal}, shutting down gracefully`);
  server.close(() => {
    console.log('all connections closed, exiting');
    process.exit(0);
  });

  // Safety net: if something hangs, do not block forever.
  setTimeout(() => {
    console.error('could not close connections in time, forcing exit');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM')); // from Kubernetes / docker stop
process.on('SIGINT', () => shutdown('SIGINT'));   // from Ctrl+C in your terminal
