# Interview question bank

Questions and short answers, collected as we finish each phase.
Keep the answers short enough to say out loud in 60–90 seconds.

---

## Phase 1 — Application fundamentals

**What does "stateless" mean, and why does Kubernetes care?**
The app keeps no data in its own memory or disk that matters, so any replica can
serve any request and Kubernetes can kill, reschedule or scale Pods freely.
State lives in a database, cache or object store outside the Pod.

**Where should an app write logs?**
stdout / stderr, structured as JSON. The container runtime collects them.
Files inside a container die with the Pod.

**Why listen on 0.0.0.0 and not 127.0.0.1?**
127.0.0.1 only accepts connections from inside the container's network
namespace, so probes and Service traffic are refused — the Pod runs but never
becomes Ready.

**What happens when a Pod is deleted?**
Removed from Service endpoints → `preStop` hook → SIGTERM →
wait `terminationGracePeriodSeconds` (default 30) → SIGKILL.
Apps must handle SIGTERM or they drop in-flight requests on every deploy.

**Why `npm ci` instead of `npm install` in a Dockerfile?**
`npm ci` installs exactly what `package-lock.json` says and fails if the lock
file and `package.json` disagree — reproducible builds, and faster.

**How do you inject configuration into a containerized app?**
Environment variables, from a ConfigMap (non-secret) or a Secret (sensitive),
read once at startup. Never hard-code or bake config into the image —
build the image once, deploy it to every environment.

**Difference between liveness, readiness and startup probes?**
Liveness — "is the process stuck?"; failing it **restarts** the container.
Readiness — "should this Pod receive traffic?"; failing it **removes the Pod
from Service endpoints** without restarting. Startup — "has it finished
booting?"; it runs first and pauses the other two. Dependency checks belong in
readiness only: a DB check in liveness turns a slow database into a
cluster-wide restart storm.

**Why did the same `node_modules` fail after moving from Windows to Linux?**
Some npm packages ship a compiled native binary selected at install time by
platform — `@esbuild/win32-x64` versus `@esbuild/linux-x64`. Never share
`node_modules` across operating systems; delete and reinstall. This is exactly
the class of problem container images solve: the image pins the OS, the runtime
version and the compiled artefacts together.

**Why can't a React app read a runtime environment variable?**
The build tool substitutes `VITE_*` / `REACT_APP_*` values at *build* time and
bakes them into the JS bundle. In production the container is just nginx serving
static files — no process reads env vars. Solutions: use same-origin relative
paths, fetch a `/config.json` at page load, or (worst) build per environment.

---

## Phase 2 — Docker

**Image vs container?**
An image is an immutable, layered filesystem plus metadata — a template.
A container is a running instance with a thin writable layer on top, discarded
when the container is removed.

**How do you make an image smaller?**
Multi-stage builds so build tools never reach the final image; minimal base
(alpine / distroless); `npm ci --omit=dev`; a real `.dockerignore`; clean
package caches in the same `RUN` layer that created them.
Measured here: frontend 74 MB (nginx + static files, **no Node**) vs backend
240 MB (Node runtime + prod deps).

**How do you make builds faster?**
Order instructions least-changing first — copy `package*.json` and run
`npm ci` *before* copying `src/`, so a code edit reuses the cached dependency
layer. Keep the build context small. Use BuildKit cache mounts / `--cache-from`
in CI.

**How do secrets get into a container?**
At runtime only — env vars from a Secret, or a mounted volume. Never `COPY` or
`ARG` at build time: layers are immutable, so a secret added and later `rm`'d
is still extractable from the image by anyone who pulls it.

**Why not run as root?**
Container isolation is weaker than a VM boundary; root inside makes an escape
or a host mount far more dangerous. Use a non-root `USER`, drop all
capabilities, set `readOnlyRootFilesystem`. Note: ports < 1024 need root, so a
non-root web server listens on 8080 and the Service maps 80 → 8080.

**`CMD` exec form vs shell form — why does it matter?**
Shell form (`CMD node server.js`) makes `/bin/sh` PID 1. The shell does **not**
forward SIGTERM, so graceful shutdown never runs and Kubernetes SIGKILLs the
container after the grace period, dropping in-flight requests on every deploy.
Always use the exec form: `CMD ["node", "server.js"]`.

**How do containers find each other?**
By DNS name — the Compose network in dev, CoreDNS in Kubernetes
(`backend.taskapp.svc.cluster.local`). Never by IP; IPs change on every restart.

**Compose vs Kubernetes?**
Compose runs containers on one machine; it is a dev tool. Kubernetes schedules
across a cluster and adds self-healing, rolling updates, autoscaling, service
discovery and declarative desired state. Compose has `depends_on` ordering —
**Kubernetes deliberately does not**, so every app must tolerate missing
dependencies and retry.

**A container works from the host but not from inside itself. What do you check?**
IPv6 vs IPv4 on `localhost`. Inside a container `/etc/hosts` maps `localhost`
to both `127.0.0.1` and `::1`. A server bound to `0.0.0.0` is IPv4-only, and a
client that tries `::1` first gets connection refused. Use an explicit
`127.0.0.1` in healthchecks and exec probes. (Kubernetes `httpGet` probes use
the Pod IP, so they avoid this; `exec` probes calling `curl localhost` do not.)

---

## Phase 3 — Terraform, VPC, ECR

*(filled in after Phase 3)*

---

## Phase 4 — EKS

*(filled in after Phase 4)*

---

## Phase 5 — Kubernetes workloads

*(filled in after Phase 5)*

---

## Phase 6 — Ingress and networking

*(filled in after Phase 6)*

---

## Phase 7 — IRSA, autoscaling, production concerns

*(filled in after Phase 7)*

---

## Phase 8 — Helm and GitOps

*(filled in after Phase 8)*
