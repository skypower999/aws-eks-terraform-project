# 03 — Phase 1: Run the app locally

Goal: both parts of the app running in **WSL Ubuntu**, talking to each other.
No Docker, no AWS, no Kubernetes yet.

**Why this comes first:** if the app is broken, a container will not fix it and
Kubernetes will only hide the error behind three more layers. Prove it works at
the simplest layer, then add one layer at a time. This habit is most of what
makes debugging a cluster possible.

> All commands here run in the **WSL Ubuntu terminal**, in `/mnt/d/Practice-EKS`.
> See [01-prerequisites.md](01-prerequisites.md) for why.

---

## What we are running

```
   Browser (Windows)
      │  http://localhost:5173
      ▼
┌─────────────────┐   proxies /api   ┌──────────────────┐
│ Vite dev server │ ───────────────► │  Node API        │
│ React UI        │                  │  Express         │
│ port 5173       │                  │  port 3000       │
└─────────────────┘                  └──────────────────┘
        both processes run inside WSL     tasks kept in memory
```

Two processes, so you need **two WSL terminals**.

> **Why does `localhost` work from the Windows browser?**
> WSL2 forwards `localhost` between Windows and the Linux VM automatically.
> A port opened in WSL is reachable at `localhost:<port>` in your Windows
> browser. This only works because the app listens on `0.0.0.0` and not
> `127.0.0.1` — the same reason a container must listen on `0.0.0.0`.

---

## Step 0 — Dependencies (already done)

`npm install` reads `package.json` and downloads every library into
`node_modules/`. That folder is large, is in `.gitignore`, and is never
committed — it is rebuilt from `package.json` + `package-lock.json`.

This was already run for you from WSL. If you ever need to redo it:

```bash
cd /mnt/d/Practice-EKS/app/backend  && npm install
cd /mnt/d/Practice-EKS/app/frontend && npm install
```

---

## Step 1 — Start the backend

**Terminal 1:**

```bash
cd /mnt/d/Practice-EKS/app/backend
npm run dev
```

Expected output:

```
task-api listening on 0.0.0.0:3000  env=local  instance=EMPOWERRF12
```

`npm run dev` uses `node --watch`, which restarts the process when you edit a
file. `npm start` runs it without watching — that is what the container will use.

---

## Step 2 — Test it without a browser

**Terminal 3** (yes, open a third one — this is how you will debug Pods later):

```bash
curl -s localhost:3000/healthz
curl -s localhost:3000/readyz
curl -s localhost:3000/api/info
curl -s localhost:3000/api/tasks
```

Create a task:

```bash
curl -s -X POST localhost:3000/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{"title":"my first task"}'
```

Delete one:

```bash
curl -s -X DELETE localhost:3000/api/tasks/1 -w '%{http_code}\n'
```

`-w '%{http_code}\n'` prints the HTTP status code. `DELETE` returns **204 No
Content** — success with an empty body. Learn to check status codes, not just
output; a 500 and an empty 200 look identical otherwise.

Watch Terminal 1 — each request prints a JSON log line. Structured JSON logs
are what CloudWatch, Loki and Elasticsearch can parse. Plain text logs are much
harder to query.

---

## Step 3 — Start the frontend

**Terminal 2:**

```bash
cd /mnt/d/Practice-EKS/app/frontend
npm run dev
```

Expected output:

```
  VITE v5.4.21  ready in 400 ms
  ➜  Local:   http://localhost:5173/
```

Open **http://localhost:5173** in your Windows browser.

Add a task, tick it, delete it. At the bottom of the page you will see which
instance answered, the environment, and the uptime. That footer becomes very
useful once we run three replicas in Kubernetes.

---

## Step 4 — Prove the pieces are really separate

The important exercise. Do not skip it.

1. With both running, add a task in the browser. It works.
2. **Stop the backend** — `Ctrl+C` in Terminal 1.
3. Reload the browser page.

You get a red banner: *Cannot reach the API*.

The UI still loads — Vite is still running. Only the API calls fail.
**Frontend and backend fail independently.** That is why they will be two
separate images, two Deployments and two Services.

4. Start the backend again and click **Retry**. Your added task is gone.

That is the in-memory store. The process restarted, so the data died with it.
Exactly what happens when a Pod restarts. Real state belongs in a database
outside the Pod — that is what "stateless" means.

---

## Step 5 — See a readiness probe fail on purpose

With the backend running, in Terminal 3:

```bash
# make the app report itself as not ready
curl -s -X POST localhost:3000/debug/ready/false

# readiness now returns 503
curl -s -o /dev/null -w 'readyz -> %{http_code}\n' localhost:3000/readyz

# liveness is still fine - the process is healthy, just not ready for traffic
curl -s -o /dev/null -w 'healthz -> %{http_code}\n' localhost:3000/healthz

# put it back
curl -s -X POST localhost:3000/debug/ready/true
```

You should see `readyz -> 503` and `healthz -> 200` at the same time.

That gap is the whole point of having two probes:

| Probe | Fails → Kubernetes does | Use it to check |
|-------|------------------------|-----------------|
| **liveness** | **restarts** the container | only that the process is not deadlocked |
| **readiness** | **removes the Pod from the Service** (no restart) | dependencies: DB, cache, warm-up |
| **startup** | restarts, but only during boot | slow-starting apps, so liveness can stay aggressive |

> **Common production incident:** someone puts a database check in the
> *liveness* probe. The database gets slow, every Pod's liveness fails,
> Kubernetes restarts them all at once, the restart storm makes the database
> worse. A small problem becomes an outage. Liveness must stay dumb.

---

## Step 6 — See the graceful shutdown

Stop the backend with `Ctrl+C` and look at the last lines:

```
received SIGINT, shutting down gracefully
all connections closed, exiting
```

`Ctrl+C` sends **SIGINT**. Kubernetes sends **SIGTERM** when it deletes a Pod,
waits up to `terminationGracePeriodSeconds` (default 30), then sends
**SIGKILL**. You can send the real signal yourself:

```bash
# in Terminal 3, while the server runs in Terminal 1
pkill -TERM -f 'node src/server.js'
```

Terminal 1 prints the same graceful shutdown lines and exits with code 0.

Our code catches the signal, stops accepting new connections, lets in-flight
requests finish, then exits. Without it, every deployment drops some user
requests. **Node does not do this for you** — see
[app/backend/src/server.js](../app/backend/src/server.js).

---

## Common problems

| Symptom | Cause | Fix |
|---------|-------|-----|
| `node: command not found` or `node -v` says v18 | nvm not loaded in this terminal | `source ~/.bashrc`, or open a new terminal |
| `EADDRINUSE: address already in use :::3000` | something already on port 3000 | `lsof -i :3000` then `kill <pid>`, or `pkill -f 'node src/server.js'` |
| `You installed esbuild for another platform` | `node_modules` built on Windows | `rm -rf node_modules package-lock.json && npm install` **from WSL** |
| Red banner in the UI | Backend not running | Start it in Terminal 1 |
| Blank white page | A JavaScript error | Press F12 → Console |
| Browser cannot reach localhost:5173 | app bound to 127.0.0.1 | already fixed — we use `host: true` in `vite.config.js` |

**F12 → Console and Network** is your `kubectl logs` for the frontend. When a UI
is broken in the cluster, the real error is usually there, not in the Pod logs.

---

## Checklist before Phase 2

- [ ] `node --version` shows v24 in a fresh WSL terminal
- [ ] Backend responds on `/healthz`, `/readyz`, `/api/info`, `/api/tasks`
- [ ] Frontend loads at localhost:5173 and can add / toggle / delete tasks
- [ ] You saw the red banner when the backend was down
- [ ] You saw the data disappear after a backend restart
- [ ] You saw `readyz -> 503` while `healthz -> 200`
- [ ] You saw the graceful shutdown log lines
- [ ] Code is committed and pushed to GitHub

---

## Interview questions from this phase

**Q: What does "stateless application" mean, and why does Kubernetes care?**
The app keeps no data in its own memory or filesystem that matters, so any
replica can serve any request and Kubernetes can kill, restart, reschedule or
scale Pods freely. State goes to a database, cache or object store outside the
Pod. Our in-memory task list makes this app *not* stateless — which is exactly
why the data disappears on restart.

**Q: Difference between liveness and readiness probes?**
Liveness answers "is this process stuck?" — failing it restarts the container.
Readiness answers "should this Pod get traffic?" — failing it removes the Pod
from the Service endpoints without restarting. Dependency checks belong in
readiness; putting them in liveness turns a slow database into a restart storm.

**Q: Where should an application write its logs?**
stdout and stderr, structured as JSON. The container runtime collects them.
Files inside a container are lost when the Pod dies.

**Q: Why must a container listen on 0.0.0.0 instead of 127.0.0.1?**
`127.0.0.1` only accepts connections from inside the container's own network
namespace. Probes and Service traffic come from outside it and are refused, so
the Pod shows as Running but never becomes Ready.

**Q: What happens between `kubectl delete pod` and the container disappearing?**
The Pod is removed from Service endpoints, the `preStop` hook runs, SIGTERM is
sent, Kubernetes waits `terminationGracePeriodSeconds`, then SIGKILL. An app
that ignores SIGTERM drops in-flight requests on every deploy.

**Q: Why did the same `node_modules` fail on Linux after being installed on Windows?**
Some npm packages ship a compiled native binary chosen at install time by
platform — `@esbuild/win32-x64` versus `@esbuild/linux-x64`. This is the exact
class of problem container images solve: the image pins OS, runtime version and
compiled artefacts together.

---

Next: **Phase 2 — Docker**. We containerize both parts and see why the frontend
image ends up far smaller than the backend one.
