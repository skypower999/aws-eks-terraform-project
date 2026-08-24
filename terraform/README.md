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

**A note on state:** we start with local state (a `terraform.tfstate` file), then
move it to an S3 bucket with DynamoDB locking in Phase 3, and talk about why
local state is unusable the moment a second person or a CI pipeline is involved.
State files contain secrets in plain text — that is why `*.tfstate` is in
`.gitignore`.
