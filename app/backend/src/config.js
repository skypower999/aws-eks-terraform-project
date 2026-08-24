// ---------------------------------------------------------------------------
// config.js
//
// ONE place that reads the environment. Nothing else in the app touches
// process.env directly.
//
// Why this pattern matters for DevOps:
//   - You can open this one file to see every knob the app has.
//   - Each value can come from a Docker `-e` flag, a Kubernetes ConfigMap,
//     or a Kubernetes Secret, with zero code changes.
//   - Defaults make the app runnable on a laptop with no setup.
// ---------------------------------------------------------------------------

import os from 'node:os';

export const config = {
  // The TCP port the API listens on.
  // In Kubernetes this becomes containerPort in the Deployment.
  port: Number(process.env.PORT) || 3000,

  // A label so we can see, in the browser, which environment answered.
  // local -> docker -> dev -> prod as we move through the phases.
  appEnv: process.env.APP_ENV || 'local',

  // Which browser origins may call this API.
  // '*' is fine for practice, dangerous in production.
  corsOrigin: process.env.CORS_ORIGIN || '*',

  // Kubernetes injects POD_NAME via the Downward API (Phase 5).
  // Outside Kubernetes we fall back to the machine hostname.
  // This is how we will prove a Service is load balancing across Pods:
  // refresh the page and watch this value change.
  instanceId: process.env.POD_NAME || os.hostname(),

  // Set to 'true' to make the readiness probe start failing.
  // We use this in Phase 5 to demonstrate what readiness actually does.
  version: process.env.APP_VERSION || '1.0.0',
};
