# 05 — Phase 3a: AWS account setup

Everything here you run yourself. Nothing costs money yet — but the very first
step exists so that nothing ever costs you money by surprise.

Do the steps in order. Each one has a "why", because in an interview you will
be asked *why*, not *which button*.

---

## Step 1 — Billing budget alert (do this FIRST)

Before creating a single resource.

1. AWS Console → search **Billing and Cost Management**
2. Left menu → **Budgets** → **Create budget**
3. Choose **Use a template (simplified)** → **Monthly cost budget**
4. Budget amount: **10** (USD)
5. Email: your email
6. Create

You now get an email at 85% and 100% of $10. That is your safety net for the
rest of this project.

> **Why $10 and not $100?** Because you want the alert to fire *early*, while
> the mistake is still small. An EKS cluster left running for a month is ~$200.
> A $10 alert catches it on day two.

Also turn on **Cost Explorer** (Billing → Cost Explorer → Enable). It takes
24 hours to populate, so enable it now and it will be ready when you need it.

---

## Step 2 — Secure the root account

The root account is the email address you signed up with. It can do
*everything*, including closing the account and changing billing. It cannot be
restricted by any IAM policy.

1. Console → click your account name (top right) → **Security credentials**
2. Enable **MFA** on the root user (authenticator app on your phone)
3. Confirm there are **no root access keys**. If any exist, delete them.

Then **stop using root**. From here on you log in as an IAM user.

> **Interview question:** *What should the root account be used for?*
> Almost nothing. Account/billing settings, closing the account, and a few
> tasks that genuinely require it. It must have MFA and no access keys.
> Day-to-day work happens through IAM users/roles, or better, IAM Identity
> Center (SSO) with short-lived credentials.

---

## Step 3 — Create an IAM user for yourself

1. Console → **IAM** → **Users** → **Create user**
2. User name: `akash-admin`
3. Tick **Provide user access to the AWS Management Console** (so you can log in
   as this user instead of root)
4. Permissions → **Attach policies directly** → tick **AdministratorAccess**
5. Create

> **Why AdministratorAccess?** Only because this is a personal practice account
> and least-privilege debugging would slow your learning to a crawl. **Say this
> out loud in an interview** — knowing *why* you took the shortcut, and what the
> correct answer is, is what separates a mid-level from a junior engineer.
>
> The correct production answer: a permission set scoped to what the role
> actually needs, delivered through **IAM Identity Center (SSO)** so humans get
> short-lived credentials and never hold a long-lived access key at all.

---

## Step 4 — Create an access key for the CLI

1. IAM → Users → `akash-admin` → **Security credentials** tab
2. **Access keys** → **Create access key**
3. Use case: **Command Line Interface (CLI)** → tick the confirmation → Next
4. Description: `wsl-laptop`
5. **Create access key**
6. Copy both values now. **The secret is shown exactly once.**

---

## Step 5 — Configure the CLI (in WSL)

```bash
aws configure
```

Answer:

```
AWS Access Key ID     : AKIA...
AWS Secret Access Key : ...
Default region name   : ap-south-1
Default output format : json
```

**Region `ap-south-1` (Mumbai)** — closest to you, so lowest latency, and EKS
plus all the add-ons we need are available there. Keep the same region for
everything; resources in different regions cannot talk to each other over a
VPC without extra peering.

### Where did that go?

```bash
cat ~/.aws/config
cat ~/.aws/credentials
```

Two plain-text files in your WSL home. Not in the repo, and `.gitignore` blocks
`.aws/` as a second line of defence.

**Never commit AWS keys.** Bots scan public GitHub for the `AKIA` pattern and
find leaked keys within minutes. Our repo is public — treat this seriously.

---

## Step 6 — Verify

```bash
aws sts get-caller-identity
```

Expected:

```json
{
    "UserId": "AIDA...",
    "Account": "123456789012",
    "Arn": "arn:aws:iam::123456789012:user/akash-admin"
}
```

This is the AWS equivalent of `kubectl config current-context` — it answers
"am I logged in, and as who?". It is the **first thing to run** whenever an AWS
command mysteriously says "access denied".

A couple more checks:

```bash
aws configure list                  # which region/profile is active, and where each value came from
aws ec2 describe-regions --output table --query 'Regions[].RegionName' | head
aws s3 ls                           # empty output is fine - it means the call succeeded
```

---

## Step 7 — Bootstrap the Terraform state backend

Here is a chicken-and-egg problem worth understanding:

> Terraform stores its state in an S3 bucket.
> But the S3 bucket itself has to be created by something.
> If Terraform creates it, where does the state for *that* live?

Three ways people solve it:

1. **Create the bucket by hand (CLI), then point Terraform at it.** ← we do this
2. Create it with Terraform using local state, then migrate the state into it.
3. Use a separate "bootstrap" Terraform project with its own local state,
   committed to Git.

Option 1 is the simplest and most common. It is a one-time action per account,
and it is fine for it not to be in Terraform.

Run these — **change the bucket name**, S3 bucket names are globally unique
across all AWS customers:

```bash
# pick something nobody else will have
export TF_BUCKET="tfstate-skypower999-eks-practice"
export AWS_REGION="ap-south-1"

# 1. create the bucket
aws s3api create-bucket \
  --bucket "$TF_BUCKET" \
  --region "$AWS_REGION" \
  --create-bucket-configuration LocationConstraint="$AWS_REGION"

# 2. versioning: every state write keeps the previous version.
#    This is your undo button if a state file is corrupted or truncated.
aws s3api put-bucket-versioning \
  --bucket "$TF_BUCKET" \
  --versioning-configuration Status=Enabled

# 3. encrypt at rest. State files contain secrets in PLAIN TEXT -
#    database passwords, generated keys, everything.
aws s3api put-bucket-encryption \
  --bucket "$TF_BUCKET" \
  --server-side-encryption-configuration \
  '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'

# 4. block ALL public access. A public state bucket is a full breach.
aws s3api put-public-access-block \
  --bucket "$TF_BUCKET" \
  --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
```

Verify:

```bash
aws s3api get-bucket-versioning     --bucket "$TF_BUCKET"
aws s3api get-bucket-encryption     --bucket "$TF_BUCKET"
aws s3api get-public-access-block   --bucket "$TF_BUCKET"
```

### No DynamoDB table?

Correct — and this is a recent change worth knowing.

State locking stops two people (or two pipelines) running `apply` at the same
time and corrupting the state. The S3 backend could not lock by itself, so for
years everyone used a **DynamoDB table** for the lock.

**Terraform 1.10** added native S3 locking via conditional writes, and **1.11**
deprecated `dynamodb_table`. We confirmed it on your machine (Terraform 1.15.9):

```
Warning: Deprecated Parameter
The parameter "dynamodb_table" is deprecated. Use parameter "use_lockfile" instead.
```

So our backend will be:

```hcl
terraform {
  backend "s3" {
    bucket       = "tfstate-skypower999-eks-practice"
    key          = "eks-practice/dev/terraform.tfstate"
    region       = "ap-south-1"
    encrypt      = true
    use_lockfile = true      # S3 native locking; no DynamoDB table needed
  }
}
```

> **Know both.** Most existing codebases and most interview questions still
> assume DynamoDB. Being able to say *"we used DynamoDB because S3 could not
> lock; since Terraform 1.10 `use_lockfile` replaces it"* shows current,
> hands-on knowledge.

---

## Checklist

- [ ] $10 monthly budget alert created
- [ ] Root account has MFA and no access keys
- [ ] IAM user `akash-admin` created, logging in as that user
- [ ] Access key created and `aws configure` done
- [ ] `aws sts get-caller-identity` returns your IAM user ARN
- [ ] State bucket created with versioning + encryption + public access blocked
- [ ] You can explain why there is no DynamoDB table

---

## Interview questions from this step

**Q: Why not use the root account?**
It has unrestricted power that no IAM policy can limit, and it owns billing.
It should have MFA, no access keys, and be used only for the handful of tasks
that require it.

**Q: Access keys vs IAM roles — when do you use which?**
Access keys are long-lived credentials for a human or an external system that
cannot assume a role. Anything running *inside* AWS should use a role and get
short-lived credentials automatically: EC2 instance profiles, ECS task roles,
Lambda execution roles, and **IRSA** for EKS Pods. Long-lived keys are the
thing that leaks.

**Q: Where does Terraform state live and why does it matter?**
By default a local `terraform.tfstate`, which breaks the moment a second person
or a CI pipeline is involved. In production it goes in a remote backend — S3
with versioning (undo), encryption (state holds secrets in plain text), blocked
public access, and locking so two applies cannot run concurrently.

**Q: Terraform state contains secrets. How do you handle that?**
Treat the state file as a secret itself: encrypted bucket, restricted IAM
policy, never in Git (`*.tfstate` is in `.gitignore`). Marking an output
`sensitive = true` only hides it from CLI output — it is still plain text
inside the state.

---

Next: **Phase 3b** — we write the first Terraform module (VPC) and the ECR
repositories, then push the images we built in Phase 2.
