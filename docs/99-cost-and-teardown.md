# 99 — Cost and teardown

Read this **before** you run `terraform apply` for the first time. An EKS
cluster left running by accident is the most common way a learner gets a
surprise bill.

---

## What costs money

| Resource | Approx. cost | Free tier? |
|----------|-------------|-----------|
| EKS control plane | **$0.10 / hour** (~$73 / month) | No. Charged from the moment the cluster exists. |
| EC2 worker node (`t3.medium`) | ~$0.042 / hour each | 750 hrs/month of `t3.micro` only — too small for EKS |
| NAT Gateway | ~$0.045 / hour **+ data** | No. Often the second biggest line item. |
| Application Load Balancer | ~$0.023 / hour + LCU | No |
| EBS volume (gp3, 20 GB) | ~$1.60 / month | 30 GB free tier |
| ECR storage | $0.10 / GB / month | 500 MB free for 12 months |
| Data transfer out | $0.09 / GB after 100 GB | 100 GB/month free |

A minimal practice cluster (control plane + 2 small nodes + 1 NAT + 1 ALB) runs
roughly **$0.25–0.30 per hour**. That is fine for a 3-hour practice session
(under $1). It is **~$200 per month** if you forget to delete it.

---

## Rules

1. **Set a billing alarm on day one.** AWS Console → Billing → Budgets →
   create a $10 monthly budget with an email alert. Do this before anything else.
2. **`terraform destroy` at the end of every session.** Not tomorrow. Today.
3. **Check the console after destroying.** Terraform only deletes what it
   created. Things Kubernetes created — load balancers from a `Service` of type
   `LoadBalancer`, EBS volumes from a PVC — are invisible to Terraform and can
   survive. They keep billing.
4. **Delete Kubernetes resources before destroying the cluster.** Otherwise the
   orphaned ALB may block VPC deletion, and `terraform destroy` hangs for
   20 minutes before failing.

---

## Teardown order (from Phase 5 onwards)

```powershell
# 1. Remove anything that created AWS resources from inside the cluster
kubectl delete ingress --all --all-namespaces
kubectl delete svc --all-namespaces --field-selector spec.type=LoadBalancer
kubectl delete pvc --all --all-namespaces

# 2. Give AWS a minute to actually delete the ALB / EBS volumes
#    (watch the EC2 console: Load Balancers, and Volumes)

# 3. Destroy the infrastructure
cd d:\Practice-EKS\terraform\envs\dev
terraform destroy
```

---

## Manual check after teardown

In the AWS Console for your region (`ap-south-1`), confirm these are empty:

- EKS → Clusters
- EC2 → Instances, Volumes, Elastic IPs, **Load Balancers**
- VPC → NAT Gateways, your practice VPC
- ECR → repositories (images cost storage, but it is small — keeping them is fine)
- CloudWatch → Log groups (`/aws/eks/...` — tiny cost, but tidy up)

**Elastic IPs are the sneaky one.** An unattached Elastic IP is charged
~$0.005/hour even though nothing is using it.

---

## Cheaper practice options

If cost is a worry:

- **kind** or **minikube** on your laptop — free, and enough for Phases 5 and 8
  (Deployments, Services, ConfigMaps, Helm, ArgoCD). Not enough for IRSA,
  ALB Ingress, or the AWS-specific parts.
- Do the EKS phases in **one focused session**, then destroy.
- Use **Fargate** profiles instead of node groups for very light workloads —
  you pay per Pod per second, with no idle EC2 cost.
- Use **spot instances** for the node group — 60–70% cheaper, and being forced
  to handle interruptions is genuinely good interview material.

---

## Interview note

> **Q: How do you control Kubernetes costs on AWS?**
>
> Right-size requests and limits (over-requesting wastes whole nodes);
> use the Cluster Autoscaler or Karpenter to scale nodes to actual demand;
> put non-critical workloads on Spot; use a single shared ALB via Ingress
> instead of one ELB per Service; avoid unnecessary NAT Gateways by using VPC
> endpoints for S3/ECR; and tag everything so Cost Explorer can attribute
> spend per team. Kubecost or OpenCost gives per-namespace chargeback.
