# 00 — Roadmap

This is the full plan. We finish one phase completely before starting the next.
Each phase adds one new idea, so nothing feels like magic later.

---

## Phase 0 — Setup ✅

Install tools, create the repo folders, push to GitHub.

- Doc: [01-prerequisites.md](01-prerequisites.md)

---

## Phase 1 — Run the app on your laptop 👉

Write a small Node.js API and a React UI. Run both with `npm`. No Docker yet.

**Why first?** If you cannot run something on your laptop, you cannot debug it
in a container, and you definitely cannot debug it in Kubernetes. Always prove
the app works at the simplest layer first.

- Docs: [02-nodejs-and-react-for-devops.md](02-nodejs-and-react-for-devops.md),
  [03-run-the-app-locally.md](03-run-the-app-locally.md)

---

## Phase 2 — Docker

Write a `Dockerfile` for the backend and one for the frontend. Build images,
run them, then connect them together with Docker Compose.

Topics: base images, layer caching, **multi-stage builds**, `.dockerignore`,
running as a non-root user, image size, `EXPOSE` vs published ports.

---

## Phase 3 — Terraform basics + VPC + ECR

Write your first Terraform module. Create a VPC (the network) and an ECR
repository (the image registry). Push your Docker images to ECR.

Topics: providers, resources, variables, outputs, state, `terraform plan/apply`,
remote state in S3 with **native locking** (`use_lockfile` — not DynamoDB, see
[../terraform/README.md](../terraform/README.md)), and how to write a
**reusable module**.

Split into two parts:

- **3a** — AWS account, IAM user, CLI, state bucket →
  [05-aws-account-setup.md](05-aws-account-setup.md)
- **3b** — the VPC and ECR modules, and pushing our Phase 2 images

> **Note:** In your day job you use **ACR** (Azure Container Registry).
> On AWS the equivalent is **ECR** (Elastic Container Registry). Same idea,
> different cloud. The big difference is authentication: ECR uses a short-lived
> token you fetch with `aws ecr get-login-password`.

---

## Phase 4 — Terraform EKS cluster

Create the EKS control plane and a managed node group.

Topics: control plane vs data plane, node groups vs Fargate, the `aws-auth`
ConfigMap / EKS access entries, `aws eks update-kubeconfig`, cluster add-ons
(CoreDNS, kube-proxy, VPC CNI, EBS CSI driver).

---

## Phase 5 — Deploy to Kubernetes

Write plain YAML manifests: Namespace, Deployment, Service, ConfigMap, Secret.

Topics: Pod vs ReplicaSet vs Deployment, labels and selectors, ClusterIP vs
NodePort vs LoadBalancer, liveness / readiness / startup probes, requests and
limits, rolling updates and rollbacks.

---

## Phase 6 — Ingress and a real URL

Install the AWS Load Balancer Controller. Expose the app through an Ingress
so one ALB serves both the frontend and the `/api` path.

Topics: Ingress vs Service, ALB vs NLB, target types (`ip` vs `instance`),
TLS with ACM, DNS with Route 53 / ExternalDNS.

---

## Phase 7 — Production-shaped concerns

Topics: **IRSA** (IAM Roles for Service Accounts — how a Pod gets AWS
permissions without any access key), HorizontalPodAutoscaler, Cluster
Autoscaler vs Karpenter, PodDisruptionBudget, resource tuning, node taints
and tolerations, affinity rules.

---

## Phase 8 — Helm and GitOps

Convert the raw YAML into a Helm chart with `values.yaml` per environment.
Then install ArgoCD and let it sync the cluster from Git.

You already use Helm and ArgoCD at work, so this phase will feel familiar —
the goal here is to see the EKS-specific parts.

---

## Phase 9 — Observability, cost, teardown

Topics: `kubectl logs` / `describe` / `events`, metrics-server, CloudWatch
Container Insights, Prometheus + Grafana, and how to destroy everything so
your AWS bill stays near zero.

---

## Interview preparation

After each phase, we add the likely interview questions and short answers to
[interview/README.md](interview/README.md).
