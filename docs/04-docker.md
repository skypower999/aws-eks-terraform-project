# 04 — Phase 2: Docker

Goal: turn both parts of the app into container images, and run the whole
stack with one command.

**Why this comes before Kubernetes:** Kubernetes does not build images and does
not run applications. It runs *containers*. If your image is wrong, Kubernetes
will faithfully run the wrong thing on twenty nodes. Every Kubernetes problem
you will ever debug starts with the question "is the image correct?".

---

## The mental model

| Term | What it is |
|------|-----------|
| **Dockerfile** | The recipe. Text instructions. |
| **Image** | The result of building the recipe. Read-only, layered, immutable. Like a class. |
| **Container** | A running instance of an image, with a writable layer on top. Like an object. |
| **Registry** | Where images are stored and shared. Docker Hub, ECR, ACR. |

An image is **layers stacked on top of each other**. Each Dockerfile
instruction creates one layer. Layers are cached and shared: if ten images use
`node:24-alpine`, that base is stored once on the machine.

Two consequences that matter:

1. **Layers are immutable.** If you `COPY secret.txt` in one layer and
   `RUN rm secret.txt` in the next, the file is still in the image — anyone can
   extract it. This is why `.dockerignore` exists, and why secrets go in
   at *runtime*, never at build time.
2. **A container is disposable.** Its writable layer dies with it. Same lesson
   as Phase 1: state belongs outside.

---

## What we built

```
app/backend/
├── Dockerfile          2 stages: install deps -> runtime
└── .dockerignore

app/frontend/
├── Dockerfile          2 stages: build with Node -> serve with nginx
├── .dockerignore
└── nginx/
    └── default.conf.template

docker-compose.yml      runs both together
```

---

## Idea 1 — Layer caching, and why order matters

Look at the top of [app/backend/Dockerfile](../app/backend/Dockerfile):

```dockerfile
COPY package.json package-lock.json ./     # rarely changes
RUN npm ci --omit=dev                      # slow
COPY src ./src                             # changes constantly
```

Docker rebuilds a layer only if its inputs changed, and **every layer after it**.

Because `src/` is copied *after* `npm ci`, editing a source file reuses the
cached dependency layer. Build time drops from ~30 seconds to ~1 second.

Now imagine the reverse:

```dockerfile
COPY . .                                   # changes on every commit
RUN npm ci --omit=dev                      # therefore ALWAYS re-runs
```

Every one-character change re-downloads every package. On a CI pipeline running
50 times a day, that is hours of wasted compute.

> **Interview question:** *How do you speed up Docker builds?*
> Order instructions from least-frequently-changed to most-frequently-changed.
> Copy dependency manifests and install dependencies before copying source code.
> Use `.dockerignore` to keep the build context small. Use a shared build cache
> in CI (`--cache-from`, or BuildKit's registry cache).

---

## Idea 2 — Multi-stage builds

The frontend Dockerfile has two `FROM` lines. The first stage has Node, npm,
Vite, esbuild and 63 packages. The second stage has nginx and a folder of
static files.

`COPY --from=build /app/dist /usr/share/nginx/html` takes **only** the build
output. Everything else in stage 1 is discarded.

Measured result on this project:

| Image | Size | Contains |
|-------|------|----------|
| `task-api:local` | **240 MB** | Node runtime + 70 production packages |
| `task-ui:local` | **74 MB** | nginx + ~150 KB of static files. **No Node at all.** |

We proved it:

```bash
$ docker run --rm --entrypoint sh task-ui:local -c 'command -v node || echo "no node"'
no node
```

Why it matters beyond size:

- **Faster Pod startup.** A node pulls the image before starting the container.
- **Smaller attack surface.** No npm, no compilers, no source code to leak.
- **Fewer CVEs.** A vulnerability scanner can only flag packages that are
  present. Removing Node from the frontend image removes hundreds of potential
  findings at a stroke. This is exactly the image-hardening work you do at your
  job.

> **Interview question:** *How do you containerize a React app?*
> Multi-stage build. Stage 1 uses a Node image to run `npm ci && npm run build`.
> Stage 2 uses nginx (or any static server) and copies only `dist/`. The final
> image ships no Node.js, no `node_modules` and no source.

---

## Idea 3 — Do not run as root

By default a container runs as **root** (uid 0). If an attacker gets code
execution, they are root inside the container — a much better position from
which to attempt a container escape.

```bash
$ docker run --rm task-api:local id
uid=1000(node) gid=1000(node)

$ docker run --rm --entrypoint sh task-ui:local -c id
uid=101(nginx) gid=101(nginx)
```

- Backend: the official `node` image ships an unprivileged `node` user, so
  `USER node` is all it takes.
- Frontend: we use **`nginxinc/nginx-unprivileged`** instead of the standard
  `nginx` image. The standard one starts its master process as root so it can
  bind port 80. The unprivileged variant never runs as root and listens on
  **8080** instead.

**Why port 8080 and not 80:** on Linux, ports below 1024 are privileged and
require root (or the `CAP_NET_BIND_SERVICE` capability) to bind. Running as a
non-root user means using a high port. A Kubernetes Service maps port 80 to
container port 8080 anyway, so users never see the difference.

In Phase 5 we enforce this from the Kubernetes side:

```yaml
securityContext:
  runAsNonRoot: true            # kubelet REFUSES to start a root image
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true
  capabilities:
    drop: ["ALL"]
```

---

## Idea 4 — Exec form vs shell form (this one breaks graceful shutdown)

```dockerfile
CMD ["node", "src/server.js"]     # EXEC form  -> node is PID 1
CMD node src/server.js            # SHELL form -> /bin/sh is PID 1
```

With shell form, Docker runs `/bin/sh -c "node src/server.js"`. The shell
becomes PID 1, Node becomes a child. When Kubernetes sends **SIGTERM**, the
shell receives it and **does not forward it**. Your graceful shutdown handler
never runs. After `terminationGracePeriodSeconds` (default 30) the container is
SIGKILLed, dropping every in-flight request — on every single deploy.

We verified the exec form works:

```
task-api  | received SIGTERM, shutting down gracefully
task-api  | all connections closed, exiting
```

> **Always use the exec form (JSON array) for `CMD` and `ENTRYPOINT`.**
> If you genuinely need a shell wrapper, add an init like `tini`
> (`docker run --init`) so signals are forwarded and zombie processes reaped.

---

## Idea 5 — Runtime config for a static frontend

Phase 1 left us a problem: a React bundle is just static files, so it cannot
read an environment variable. But the **web server in front of it can**.

[nginx/default.conf.template](../app/frontend/nginx/default.conf.template) is a
`.template`, not a `.conf`. The official nginx image runs `envsubst` over
`/etc/nginx/templates/*.template` **at container start** and writes the result
to `/etc/nginx/conf.d/`. So:

```nginx
proxy_pass ${BACKEND_URL};
```

becomes, at startup:

```bash
$ docker compose exec frontend grep proxy_pass /etc/nginx/conf.d/default.conf
proxy_pass       http://backend:3000;
```

One image, different behaviour per environment, **no rebuild**. That is
"build once, deploy everywhere" — the artefact you tested in dev is bit-for-bit
the artefact that reaches prod.

`NGINX_ENVSUBST_FILTER="^BACKEND_"` restricts substitution to variables starting
with `BACKEND_`. Without it, envsubst could also eat nginx's own runtime
variables like `$host` and `$uri`.

---

## Idea 6 — Service discovery by name

In [docker-compose.yml](../docker-compose.yml):

```yaml
BACKEND_URL: "http://backend:3000"
```

`backend` is the **service name**. Compose runs a DNS server on its network so
containers find each other by name.

Kubernetes does exactly the same thing with **CoreDNS**. A Service named
`backend` in namespace `taskapp` resolves as:

```
backend
backend.taskapp
backend.taskapp.svc.cluster.local
```

Same idea, same reason: container IPs change on every restart, so you never
hard-code them.

**But note what Compose has that Kubernetes does not:**

```yaml
depends_on:
  backend:
    condition: service_healthy
```

**Kubernetes has no startup ordering.** Pods start in whatever order the
scheduler picks. Every service must tolerate its dependencies being temporarily
unavailable and retry. Our frontend already does — it shows a red banner and a
Retry button instead of crashing. Interviewers ask this to see whether you have
actually run things in a cluster.

---

## The bug we hit, and why it is worth remembering

The backend healthcheck failed even though the app was perfectly healthy:

```
task-api   Up 24 seconds (unhealthy)
```

From the host, it worked:

```bash
$ curl -s localhost:3000/healthz
{"status":"ok"}
```

From inside the container, it did not:

```bash
$ docker compose exec backend wget -qO- http://localhost:3000/healthz
wget: can't connect to remote host: Connection refused
```

**Cause.** Inside the container, `/etc/hosts` maps `localhost` to **two**
addresses:

```
127.0.0.1   localhost
::1         localhost ip6-localhost ip6-loopback
```

Node's `app.listen(port, '0.0.0.0')` binds **IPv4 only**:

```
tcp  0.0.0.0:3000   LISTEN
```

busybox `wget` tried the IPv6 address `::1` first, got connection refused, and
gave up. The fix was one word:

```yaml
test: ["CMD", "wget", "-q", "--spider", "http://127.0.0.1:3000/healthz"]
```

> **Remember the symptom, not just the fix:** *"works from the host, fails from
> inside the container"* → suspect IPv6 vs IPv4 on `localhost`.
> Use an explicit `127.0.0.1` in healthchecks and exec probes.
>
> Related detail worth knowing: Kubernetes `httpGet` probes connect to the
> **Pod IP**, not to localhost, so they avoid this trap. `exec` probes that
> shell out to `curl localhost` do not.

Second small lesson from the same bug: **alpine has no `curl`**. It ships
busybox `wget`. Knowing what is actually inside your base image is a real
debugging skill — `kubectl exec` into a distroless Pod and you will not even
have a shell.

---

## Commands

### Build

```bash
cd /mnt/d/Practice-EKS

docker build -t task-api:local ./app/backend
docker build -t task-ui:local  ./app/frontend

docker images | grep task-
```

### Run the whole stack

```bash
docker compose up -d --build --wait
docker compose ps
```

Open **http://localhost:8080**. The footer now says `env docker` and the
instance is a container ID instead of your hostname.

> Port 8080, not 5173. 5173 was the Vite dev server, which no longer exists in
> production — nginx serves pre-built files. Also: **stop your `npm run dev`
> backend first**, or port 3000 will already be taken and the container will
> fail to start.

### Inspect

```bash
docker compose logs -f backend          # follow logs  (-> kubectl logs -f)
docker compose exec backend sh          # shell inside  (-> kubectl exec -it)
docker compose ps                       # status        (-> kubectl get pods)
docker inspect task-api | less          # full details  (-> kubectl describe)
docker stats                            # live CPU/mem  (-> kubectl top)
```

Those parallels are not a coincidence — learn the Docker ones and the
`kubectl` ones will feel familiar.

### Useful checks

```bash
# What user does the image run as?
docker run --rm task-api:local id

# Does the frontend image really have no Node?
docker run --rm --entrypoint sh task-ui:local -c 'command -v node || echo "no node"'

# Did envsubst fill in the template at startup?
docker compose exec frontend grep proxy_pass /etc/nginx/conf.d/default.conf

# Inspect the layers and their sizes
docker history task-api:local
```

### Stop

```bash
docker compose down        # stop and remove containers + network
docker compose down -v     # also remove volumes
```

---

## Exercises

Do these — each one teaches something you will need in Phase 5.

**1. Prove the SPA fallback works.**
```bash
curl -s -o /dev/null -w '%{http_code}\n' localhost:8080/some/route/that/does/not/exist
```
Expect `200`. Now comment out the `try_files` line in the nginx template,
rebuild, and try again — you get `404`. That is the classic "refreshing any page
except the home page breaks" bug.

**2. Break the readiness endpoint and watch nothing happen.**
```bash
curl -s -X POST localhost:8080/api/debug/ready/false
curl -s -o /dev/null -w '%{http_code}\n' localhost:3000/readyz     # 503
docker compose ps                                                  # still "healthy"
```
Compose's healthcheck watches `/healthz`, not `/readyz`. In Phase 5 Kubernetes
will watch both, and you will see the Pod drop out of the Service endpoints.

**3. See the image layers.**
```bash
docker history task-ui:local
```
Notice the `nginx` base layers and one small layer for your `dist/`.

**4. Deliberately make a bad image.**
Change `CMD ["node", "src/server.js"]` to `CMD node src/server.js`, rebuild,
then `docker compose stop backend` and read the logs. The graceful shutdown
lines are gone, and the stop takes ~10 seconds instead of being instant —
Docker waited, then killed it. Change it back.

---

## Interview questions from this phase

**Q: What is the difference between an image and a container?**
An image is an immutable, layered filesystem plus metadata — a template.
A container is a running instance of an image with a thin writable layer on
top. The writable layer is discarded when the container is removed.

**Q: How do you make a Docker image smaller?**
Multi-stage builds so build tools never reach the final image; a minimal base
(alpine, distroless); `npm ci --omit=dev`; a proper `.dockerignore`; combine
related `RUN` steps and clean package caches in the same layer.

**Q: How do you make Docker builds faster?**
Order instructions least-changing first; copy dependency manifests and install
before copying source; keep the build context small with `.dockerignore`; use
BuildKit cache mounts and `--cache-from` in CI.

**Q: How do secrets get into a container?**
At runtime — environment variables from a Secret, or a mounted volume. Never
with `COPY` or `ARG` at build time: image layers are immutable, so a secret
copied in and later deleted is still recoverable by anyone who pulls the image.

**Q: Why should a container not run as root?**
Container isolation is not a security boundary as strong as a VM. Running as
root makes a container escape or a host mount far more dangerous. Use a
non-root `USER`, drop all capabilities, and set `readOnlyRootFilesystem`.

**Q: `CMD` vs `ENTRYPOINT`?**
`ENTRYPOINT` is the fixed executable; `CMD` provides default arguments and is
overridden by whatever you pass to `docker run`. Always use the exec form — the
shell form makes `/bin/sh` PID 1, which does not forward SIGTERM.

**Q: How do containers find each other?**
By DNS name, resolved by the container platform — the Compose network in
development, CoreDNS in Kubernetes. Never by IP: IPs change on every restart.

**Q: Docker Compose vs Kubernetes?**
Compose runs containers on one machine and is a development tool. Kubernetes
schedules them across a cluster and adds self-healing, rolling updates,
autoscaling, service discovery, and declarative desired state. Compose has
`depends_on` ordering; Kubernetes deliberately does not — apps must retry.

---

## Checklist before Phase 3

- [ ] Both images build: `docker images | grep task-`
- [ ] `docker compose up -d --wait` reports both containers healthy
- [ ] http://localhost:8080 works and the footer says `env docker`
- [ ] You confirmed the frontend image has no `node` binary
- [ ] You saw the SIGTERM graceful shutdown in `docker compose logs backend`
- [ ] You can explain why the healthcheck needed `127.0.0.1` instead of `localhost`
- [ ] Committed and pushed

---

Next: **Phase 3 — Terraform, VPC and ECR.** We write our first Terraform
module, create a real AWS network and an image registry, and push these two
images to it. AWS account and a billing alarm needed — see
[99-cost-and-teardown.md](99-cost-and-teardown.md) first.
