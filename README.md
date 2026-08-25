# Practice-EKS

A hands-on learning project. Goal: build a small web application, containerize it,
and run it on **AWS EKS**, with all cloud infrastructure created by **Terraform modules**.

This repo is written for a **DevOps engineer who is new to Kubernetes, React and Node.js**,
and who is preparing for job interviews. Every step has a document that explains
*what* we did, *why* we did it, and *what an interviewer may ask*.

---

## The application

A simple **Task Tracker**:

- **Backend** — Node.js + Express REST API (`app/backend`)
- **Frontend** — React (Vite) single page app (`app/frontend`)

It is deliberately small. The point is not the app. The point is the *journey*
from laptop to a production-shaped EKS cluster.

---

## The journey (we do these one by one)

| Phase | What we do | Status |
|-------|-----------|--------|
| 0 | Install tools, set up the repo | ✅ done |
| 1 | Write the app and run it **locally** (no Docker) | ✅ done |
| 2 | Write Dockerfiles, build images, run with Docker Compose | ✅ done |
| 3 | Terraform: VPC + **ECR**, push images to ECR | 👉 current |
| 4 | Terraform: **EKS cluster** + node group | ⬜ |
| 5 | Kubernetes manifests: Deployment, Service, ConfigMap, Secret | ⬜ |
| 6 | Ingress + AWS Load Balancer Controller, real URL | ⬜ |
| 7 | IRSA, autoscaling (HPA + Cluster Autoscaler), probes, resource limits | ⬜ |
| 8 | Helm chart, then GitOps (ArgoCD) | ⬜ |
| 9 | Observability, cost control, teardown | ⬜ |

Full detail: [docs/00-roadmap.md](docs/00-roadmap.md)

---

## Repository layout

```
Practice-EKS/
├── app/
│   ├── backend/          Node.js + Express API
│   └── frontend/         React (Vite) UI
├── terraform/
│   ├── modules/          Reusable modules (vpc, ecr, eks, ...)
│   └── envs/dev/         The environment that uses those modules
├── k8s/                  Kubernetes YAML manifests
└── docs/                 Learning notes, one file per topic
```

---

## Development environment

Everything runs in **WSL Ubuntu 24.04**, not Windows PowerShell. The repo sits
at `d:\Practice-EKS` on Windows, which WSL sees as `/mnt/d/Practice-EKS`.
Node is managed by **nvm**, pinned to the version in [.nvmrc](.nvmrc).

Reason: EKS nodes run Linux, containers run Linux, and every AWS/Kubernetes tool
is first-class there. Practising on Linux means the commands you learn are the
commands you will actually use on the job.

---

## Start here

1. [docs/01-prerequisites.md](docs/01-prerequisites.md) — the WSL setup and tools
2. [docs/02-nodejs-and-react-for-devops.md](docs/02-nodejs-and-react-for-devops.md) — the 20% of Node/React you need
3. [docs/03-run-the-app-locally.md](docs/03-run-the-app-locally.md) — Phase 1
4. [docs/04-docker.md](docs/04-docker.md) — Phase 2
5. [docs/05-aws-account-setup.md](docs/05-aws-account-setup.md) — Phase 3a

Run the whole stack:

```bash
cd /mnt/d/Practice-EKS
docker compose up -d --build --wait
# open http://localhost:8080
```

---

## A note on cost

EKS is **not free**. The control plane costs about **$0.10 per hour** (~$73/month)
and every worker node and load balancer costs extra. Always run the teardown
steps when you finish a practice session. See [docs/99-cost-and-teardown.md](docs/99-cost-and-teardown.md).
