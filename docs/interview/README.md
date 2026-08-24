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

**Why can't a React app read a runtime environment variable?**
The build tool substitutes `VITE_*` / `REACT_APP_*` values at *build* time and
bakes them into the JS bundle. In production the container is just nginx serving
static files — no process reads env vars. Solutions: use same-origin relative
paths, fetch a `/config.json` at page load, or (worst) build per environment.

---

## Phase 2 — Docker

*(filled in after Phase 2)*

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
