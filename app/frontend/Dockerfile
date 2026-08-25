# =============================================================================
# Frontend image - React built by Vite, served by nginx
#
# This is the classic multi-stage build, and the clearest example of why
# multi-stage exists:
#
#   Stage 1 needs Node, npm, Vite, esbuild and ~63 packages  -> ~250 MB
#   Stage 2 needs nginx and a folder of static files         -> ~50 MB
#
# The final image contains NO Node.js, NO npm, NO node_modules and NO source
# code. Only compiled HTML/CSS/JS. Smaller pulls, faster Pod startup, and far
# fewer packages for a vulnerability scanner to flag - which is exactly the
# kind of image-hardening work you do at your job.
# =============================================================================


# -----------------------------------------------------------------------------
# STAGE 1: build - turn JSX into plain static files
# -----------------------------------------------------------------------------
FROM node:24-alpine AS build

WORKDIR /app

# Manifests first, for layer caching. See the backend Dockerfile for the full
# explanation - it is the same trick.
COPY package.json package-lock.json ./

# NOTE: no --omit=dev here. Vite and @vitejs/plugin-react are devDependencies,
# and we need them to build. That is fine: this stage is thrown away.
RUN npm ci

# Now the source. This layer changes on every code edit, which is why it comes
# after the expensive npm ci.
COPY . .

# Produces /app/dist - the only thing stage 2 will take.
RUN npm run build


# -----------------------------------------------------------------------------
# STAGE 2: runtime - nginx serving the built files
# -----------------------------------------------------------------------------
# nginx-unprivileged instead of the standard nginx image.
#
# The standard nginx image starts its master process as root (so it can bind
# port 80) and drops workers to the nginx user. This variant never runs as root
# at all - it runs as uid 101 and listens on 8080. It is a drop-in replacement
# and it is what you want under a Kubernetes securityContext of
# runAsNonRoot: true.
FROM nginxinc/nginx-unprivileged:1.27-alpine

# Only substitute variables whose names start with BACKEND_.
# Without this filter, envsubst could also eat nginx's own runtime variables
# like $host and $uri, breaking the config in confusing ways.
ENV NGINX_ENVSUBST_FILTER="^BACKEND_"

# A sane default so `docker run` works with no extra flags.
# docker-compose and Kubernetes override it.
ENV BACKEND_URL="http://backend:3000"

# Anything in /etc/nginx/templates/*.template is passed through envsubst at
# container start and written to /etc/nginx/conf.d/.
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template

# THE key line: take ONLY the build output from stage 1.
# Node, npm and node_modules stay behind in the discarded stage.
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080

# The base image already defines the right CMD and an entrypoint that runs
# the envsubst templating, so we do not override either.
