# 01 — Prerequisites

Tools you need on the laptop, and what each one is for.

---

## What is already installed

| Tool | Version | Purpose |
|------|---------|---------|
| Docker | 28.5.2 | Build and run container images |
| kubectl | v1.34.1 | Talk to any Kubernetes cluster |
| git | 2.51.2 | Version control, push to GitHub |

> Docker is installed but the **daemon** may not be running. On Windows you must
> start **Docker Desktop** from the Start menu. Check with `docker info` —
> if it prints a server version, the daemon is up.

---

## What we still need

| Tool | Needed in | Purpose |
|------|-----------|---------|
| Node.js (LTS) | Phase 1 | Runs the backend; `npm` installs libraries and builds the React app |
| AWS CLI v2 | Phase 3 | Log in to AWS, push to ECR, fetch the kubeconfig for EKS |
| Terraform | Phase 3 | Create AWS infrastructure as code |
| Helm | Phase 6 | Install the AWS Load Balancer Controller and our own chart |
| eksctl | optional | Quick cluster commands; we mostly use Terraform instead |

---

## Install with winget (Windows)

Run these in **PowerShell**. Each one may pop a UAC prompt — that is normal.

```powershell
winget install --id OpenJS.NodeJS.LTS   -e --accept-source-agreements --accept-package-agreements
winget install --id Amazon.AWSCLI       -e --accept-source-agreements --accept-package-agreements
winget install --id HashiCorp.Terraform -e --accept-source-agreements --accept-package-agreements
winget install --id Helm.Helm           -e --accept-source-agreements --accept-package-agreements
```

**Important:** after installing, **close the terminal and open a new one**.
Installers add folders to the `PATH` environment variable, and an already-open
terminal keeps its old copy of `PATH`.

---

## Verify

```powershell
node --version        # expect v22.x or v24.x
npm --version         # expect 10.x or 11.x
aws --version         # expect aws-cli/2.x
terraform --version   # expect v1.9+ or v1.13+
helm version --short  # expect v3.x
kubectl version --client
docker info --format "{{.ServerVersion}}"
```

If a command says "not recognized", the `PATH` did not refresh — open a brand
new PowerShell window and try again.

---

## AWS account setup (needed from Phase 3, not before)

1. Create an AWS account (free tier). Add a billing alert at $10 immediately.
2. In IAM, create a user for yourself. **Do not use the root account** for daily work.
3. Give it `AdministratorAccess` for practice. (In a real job you would use a
   least-privilege policy, and an interviewer may ask you about that.)
4. Create an access key for that user.
5. Configure the CLI:

   ```powershell
   aws configure
   # AWS Access Key ID     : AKIA...
   # AWS Secret Access Key : ...
   # Default region name   : ap-south-1        (Mumbai - closest to India)
   # Default output format : json
   ```

6. Test it:

   ```powershell
   aws sts get-caller-identity
   ```

   This prints your account ID and the ARN of the identity you are using.
   It is the fastest way to answer "am I logged in, and as who?".

### Where do the credentials live?

`aws configure` writes two plain-text files:

- `C:\Users\<you>\.aws\credentials` — the key and secret
- `C:\Users\<you>\.aws\config` — region and output format

They are **not** in this repo, and `.gitignore` blocks `.aws/` just in case.
Never commit AWS keys to Git. Bots scan GitHub for leaked keys within minutes.

---

## Interview note

> **Q: How does an application running inside EKS get AWS permissions?**
>
> Not with an access key. You use **IRSA** (IAM Roles for Service Accounts):
> the Pod's ServiceAccount is annotated with an IAM role ARN, and EKS injects a
> short-lived OIDC token that the AWS SDK exchanges for temporary credentials.
> No long-lived secret is ever stored in the cluster.
>
> We build this in Phase 7.
