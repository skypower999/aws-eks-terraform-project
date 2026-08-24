// ---------------------------------------------------------------------------
// health.js - the endpoints Kubernetes will call
//
// Kubernetes has three probes. They look similar but answer different questions:
//
//   livenessProbe  -> "Is this process alive, or stuck?"
//                     If it fails, Kubernetes KILLS and RESTARTS the container.
//                     Keep it dumb. It must not check the database, otherwise a
//                     slow database will make Kubernetes restart healthy Pods
//                     in a loop and turn a small problem into an outage.
//
//   readinessProbe -> "Should this Pod receive user traffic right now?"
//                     If it fails, the Pod is REMOVED from the Service
//                     endpoints but is NOT restarted. This is where you check
//                     dependencies, and it is what makes zero-downtime rolling
//                     updates possible.
//
//   startupProbe   -> "Has the app finished booting?"
//                     Runs first. While it is running, liveness and readiness
//                     are paused. Use it for slow starters (a JVM, Flink) so
//                     you do not need a huge initialDelaySeconds on liveness.
//
// This is one of the most reliably asked Kubernetes interview questions.
// ---------------------------------------------------------------------------

import { Router } from 'express';
import { config } from '../config.js';

export const healthRouter = Router();

// A switch we can flip at runtime to make readiness fail, so we can watch
// Kubernetes take the Pod out of the load balancer without restarting it.
let ready = true;

const startedAt = Date.now();

// LIVENESS - deliberately trivial. If the event loop can answer, we are alive.
healthRouter.get('/healthz', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// READINESS - in a real app this would check the database connection,
// a cache, or a required downstream service.
healthRouter.get('/readyz', (req, res) => {
  if (!ready) {
    return res.status(503).json({ status: 'not-ready' });
  }
  res.status(200).json({ status: 'ready' });
});

// A demo-only switch. In a real service you would never expose this.
// Phase 5:  curl -X POST .../debug/ready/false   and watch `kubectl get endpoints`.
healthRouter.post('/debug/ready/:value', (req, res) => {
  ready = req.params.value === 'true';
  res.json({ ready });
});

// Not a probe - a human/debug endpoint. Tells us WHICH instance answered.
// With 3 replicas behind a Service, refresh this and the instance changes.
healthRouter.get('/api/info', (req, res) => {
  res.json({
    instance: config.instanceId,
    environment: config.appEnv,
    version: config.version,
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    nodeVersion: process.version,
  });
});
