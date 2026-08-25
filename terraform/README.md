# Terraform

Empty for now. We fill this in from **Phase 3**.

Planned layout:

```
terraform/
├── modules/                 Reusable building blocks - each does ONE thing
│   ├── vpc/                 Network: VPC, subnets, IGW, NAT, route tables
│   ├── ecr/                 Container registry + lifecycle policy
│   ├── eks/                 Control plane + managed node group + add-ons
│   └── irsa/                IAM role bound to a Kubernetes ServiceAccount
│
└── envs/
    └── dev/                 The environment. Calls the modules above.
        ├── main.tf          module "vpc" { source = "../../modules/vpc" ... }
        ├── variables.tf
        ├── outputs.tf
        ├── providers.tf     AWS provider + S3 remote state backend
        └── dev.tfvars       Environment-specific values
```

**Why modules and environments are separate:** a module says *how* to build a
thing; an environment says *which* things to build and with what values. Then
`dev`, `staging` and `prod` reuse the same tested module and differ only in a
`.tfvars` file. This is the same idea as a Helm chart plus per-environment
`values.yaml`, which you already use at work.

## State

We use a **remote S3 backend from the very first `terraform init`** — no local
state at all. Local state breaks the moment a second person or a CI pipeline is
involved, and there is nothing to learn from that pain that a sentence cannot
teach.

```hcl
terraform {
  backend "s3" {
    bucket       = "tfstate-skypower999-eks-practice"
    key          = "eks-practice/dev/terraform.tfstate"
    region       = "ap-south-1"
    encrypt      = true
    use_lockfile = true      # S3 native locking - no DynamoDB table
  }
}
```

The bucket is created **by hand with the AWS CLI**, not by Terraform — see
[docs/05-aws-account-setup.md](../docs/05-aws-account-setup.md) Step 7 for the
chicken-and-egg reason, and for versioning / encryption / public-access-block.

### No DynamoDB table — and why that is worth knowing

State **locking** stops two people or two pipelines running `apply` at the same
time and corrupting the state. The S3 backend could not lock by itself, so for
years every tutorial paired it with a **DynamoDB table**.

**Terraform 1.10** added native S3 locking using conditional writes, and
**1.11** deprecated `dynamodb_table`. We confirmed this on Terraform 1.15.9:

```
Warning: Deprecated Parameter
The parameter "dynamodb_table" is deprecated. Use parameter "use_lockfile" instead.
```

It still works, but it warns. So: one less resource, one less thing to pay for.

> **Know both.** Most existing codebases and most interview questions still
> assume DynamoDB. Being able to say *"we used DynamoDB because S3 could not
> lock; since Terraform 1.10, `use_lockfile` replaces it"* shows current,
> hands-on knowledge rather than a memorised tutorial.

**State files contain secrets in plain text** — database passwords, generated
keys, everything. That is why `*.tfstate` is in `.gitignore`, why the bucket is
encrypted, and why public access is blocked. Marking an output
`sensitive = true` only hides it from CLI output; it is still readable in the
state file.
