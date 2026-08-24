# 03 — Phase 1: Run the app locally

Goal: both parts of the app running on your laptop, talking to each other.
No Docker, no AWS, no Kubernetes yet.

**Why this comes first:** if the app is broken, a container will not fix it and
Kubernetes will only hide the error behind three more layers. Prove it works at
the simplest layer, then add one layer at a time. This habit is most of what
makes debugging a cluster possible.

---

## What we are running

```
   Browser
      │  http://localhost:5173
      ▼
┌─────────────────┐   proxies /api   ┌──────────────────┐
│  Vite dev server│ ───────────────► │  Node API        │
│  React UI       │                  │  Express         │
│  port 5173      │                  │  port 3000       │
└─────────────────┘                  └──────────────────┘
                                       tasks kept in memory
```

Two processes, so you need **two terminals**.

---

## Step 1 — Install dependencies

`npm install` reads `package.json` and downloads every library into
`node_modules/`. That folder is large and is in `.gitignore` — it is never
committed. It is rebuilt from `package.json` + `package-lock.json`.

**Terminal 1 — backend**

```powershell
cd d:\Practice-EKS\app\backend
npm install
```

**Terminal 2 — frontend**

```powershell
cd d:\Practice-EKS\app\frontend
npm install
```

The first run downloads a lot and takes a minute. Later runs are cached.

---

## Step 2 — Start the backend

```powershell
cd d:\Practice-EKS\app\backend
npm run dev
```

Expected output:

```
task-api listening on 0.0.0.0:3000  env=local  instance=YOUR-PC-NAME
```

`npm run dev` uses `node --watch`, which restarts the process when you edit a
file. `npm start` runs it without watching — that is what containers use.

### Test it without a browser

In a **third** terminal:

```powershell
curl.exe http://localhost:3000/healthz
curl.exe http://localhost:3000/readyz
curl.exe http://localhost:3000/api/info
curl.exe http://localhost:3000/api/tasks
```

> Use `curl.exe`, not `curl`, in PowerShell. Bare `curl` is an alias for
> `Invoke-WebRequest`, which takes completely different flags. This trips up a
> lot of people on Windows.

Create a task:

```powershell
curl.exe -X POST http://localhost:3000/api/tasks -H "Content-Type: application/json" -d "{\"title\":\"my first task\"}"
```

Watch the backend terminal — each request prints a JSON log line. Structured
JSON logs are what CloudWatch, Loki and Elasticsearch can actually parse. Plain
text logs are much harder to query. Another good habit.

---

## Step 3 — Start the frontend

```powershell
cd d:\Practice-EKS\app\frontend
npm run dev
```

Expected output:

```
  VITE v5.x  ready in 400 ms
  ➜  Local:   http://localhost:5173/
```

Open **http://localhost:5173** in your browser.

You should see the task list. Add a task, tick it, delete it. At the bottom of
the page you will see which instance answered, the environment, and the uptime.
That footer becomes very useful once we run three replicas in Kubernetes.

---

## Step 4 — Prove the pieces are really separate

This is the important exercise, so do not skip it.

1. With both running, go to the browser and add a task. It works.
2. Now **stop the backend** (`Ctrl+C` in terminal 1).
3. Reload the browser page.

You get a red banner: *Cannot reach the API*.

The UI is still served fine — Vite is still running. Only the API calls fail.
**Frontend and backend fail independently.** That is why they will be two
separate Deployments, two separate Services, and two separate images.

4. Start the backend again and click **Retry**. Notice your added task is gone.

That is the in-memory store. The process restarted, so the data died with it.
Same thing happens every time a Pod restarts. Real state belongs in a database
outside the Pod — that is the definition of a stateless application.

---

## Step 5 — See the graceful shutdown

Stop the backend with `Ctrl+C` and look at the last lines:

```
received SIGINT, shutting down gracefully
all connections closed, exiting
```

Kubernetes sends **SIGTERM** when it deletes a Pod, waits up to
`terminationGracePeriodSeconds` (default 30), then sends **SIGKILL**. Our code
catches the signal, stops accepting new connections, lets in-flight requests
finish, and exits cleanly. Without this, every deployment drops some user
requests. Node does not do it for you — see
[app/backend/src/server.js](../app/backend/src/server.js).

---

## Common problems

| Symptom | Cause | Fix |
|---------|-------|-----|
| `'npm' is not recognized` | Node installed but `PATH` not refreshed | Open a brand new terminal |
| `EADDRINUSE: address already in use :::3000` | Another process has port 3000 | `netstat -ano \| findstr :3000` then `taskkill /PID <pid> /F` |
| Red banner in the UI | Backend not running | Start it in terminal 1 |
| `Cannot use import statement outside a module` | `"type": "module"` missing | It is already set in our `package.json` |
| Blank white page | A JavaScript error | Press F12 → Console tab |

**F12 → Console and Network** is your `kubectl logs` for the frontend. Get used
to opening it — when a UI is broken in the cluster, that is where the real
error is, not in the Pod logs.

---

## Checklist before Phase 2

- [ ] Backend responds on `/healthz`, `/readyz`, `/api/info`, `/api/tasks`
- [ ] Frontend loads at localhost:5173 and can add / toggle / delete tasks
- [ ] You saw the red banner when the backend was down
- [ ] You saw the data disappear after a backend restart
- [ ] You saw the graceful shutdown log lines
- [ ] Code is committed and pushed to GitHub

---

## Interview questions from this phase

**Q: What does "stateless application" mean, and why does Kubernetes care?**
The app keeps no data in its own memory or filesystem that matters. Any replica
can serve any request, so Kubernetes can kill, restart, reschedule or scale
Pods freely. State goes to a database, cache or object store outside the Pod.
Our in-memory task list makes this app *not* stateless — which is exactly why
data disappears on restart.

**Q: Where should an application write its logs?**
To stdout and stderr, as structured JSON. The container runtime collects them.
Writing to a file inside a container means the logs are lost when the Pod dies,
and you would need a sidecar or a volume to get them out.

**Q: Why must a container listen on 0.0.0.0 instead of 127.0.0.1?**
`127.0.0.1` only accepts connections from inside the container's own network
namespace. Probes and Service traffic arrive from outside it and would be
refused, so the Pod looks "Running" but never becomes Ready.

**Q: What happens between `kubectl delete pod` and the container disappearing?**
The Pod is removed from Service endpoints, `preStop` hooks run, SIGTERM is sent,
Kubernetes waits `terminationGracePeriodSeconds`, then SIGKILL. An app that
ignores SIGTERM drops in-flight requests on every deploy.

---

Next: **Phase 2 — Docker**. We will containerize both parts, and see why the
frontend image ends up 20× smaller than the backend one.
