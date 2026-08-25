# =============================================================================
# Backend image - Node.js + Express API
#
# Two stages. The final image keeps only what is needed to RUN the app,
# not what was needed to BUILD it.
# =============================================================================


# -----------------------------------------------------------------------------
# STAGE 1: deps - install production dependencies
# -----------------------------------------------------------------------------
# Pin the version. Never use `node:latest` - it changes under you and makes
# builds unreproducible. Alpine is a tiny Linux (~5 MB base) so the image stays
# small, which means faster pulls and a smaller vulnerability surface.
FROM node:24-alpine AS deps

WORKDIR /app

# Copy ONLY the manifest files first, not the whole project.
#
# This is the single most important Dockerfile technique: LAYER CACHING.
# Docker caches each instruction. A layer is rebuilt only if its inputs changed.
# Because package*.json changes rarely but src/ changes constantly, doing the
# slow `npm ci` before copying src/ means editing a source file reuses the
# cached dependency layer instead of re-downloading everything.
#
# Reverse these two steps and every one-character code change costs a full
# npm install. Interviewers ask exactly this.
COPY package.json package-lock.json ./

# npm ci, not npm install:
#   - installs EXACTLY what package-lock.json says (reproducible)
#   - fails loudly if the lock file and package.json disagree
#   - deletes node_modules first, so no stale leftovers
#
# --omit=dev skips devDependencies. Nothing that is only needed for building
# or testing belongs in a production image.
RUN npm ci --omit=dev


# -----------------------------------------------------------------------------
# STAGE 2: runtime - the image we actually ship
# -----------------------------------------------------------------------------
FROM node:24-alpine

# Many libraries change behaviour based on this: less logging, more caching,
# and Express skips generating expensive stack traces.
ENV NODE_ENV=production

WORKDIR /app

# Copy the installed dependencies from stage 1. The npm cache, build tools and
# anything else stage 1 created are left behind and never reach this image.
COPY --from=deps /app/node_modules ./node_modules

COPY package.json ./
COPY src ./src

# Run as a non-root user.
#
# By default a container runs as root. If an attacker escapes the process they
# are root inside the container, which is a much better starting point for a
# container escape. The official node image ships an unprivileged `node` user
# (uid 1000), so we just switch to it.
#
# In Phase 5 we enforce this from the Kubernetes side too:
#   securityContext:
#     runAsNonRoot: true
#     allowPrivilegeEscalation: false
#     readOnlyRootFilesystem: true
# A Pod with runAsNonRoot: true will refuse to start an image that runs as root.
USER node

# Documentation only. It does NOT publish the port - `-p` or a Kubernetes
# containerPort does that. It tells a human (and some tools) what to expect.
EXPOSE 3000

# EXEC form (a JSON array), not shell form.
#
#   CMD ["node", "src/server.js"]   -> node is PID 1, receives SIGTERM directly
#   CMD node src/server.js          -> /bin/sh is PID 1; sh does NOT forward
#                                      SIGTERM, so your graceful shutdown never
#                                      runs and Kubernetes SIGKILLs the app
#                                      after 30 seconds on every deploy.
#
# We wrote SIGTERM handling in src/server.js. Shell form would silently
# throw all of it away. Another very common interview question.
CMD ["node", "src/server.js"]
