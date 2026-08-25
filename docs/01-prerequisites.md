# 01 — Prerequisites (WSL Ubuntu)

We do **everything inside WSL Ubuntu**, not Windows PowerShell.

## Why WSL and not PowerShell

- Your EKS worker nodes run Linux. Your containers run Linux. Practising on
  Linux means the commands you learn are the commands you will actually use.
- `bash`, `curl`, `jq`, `grep`, `awk` all behave the way every tutorial,
  runbook and Stack Overflow answer assumes.
- `aws`, `kubectl`, `terraform`, `helm`, `eksctl` are all first-class on Linux.
- Docker Desktop already exposes its daemon to WSL, so `docker` just works.

**Rule for this project:** if a command is in these docs, run it in the
**WSL Ubuntu terminal**, in `/mnt/d/Practice-EKS`.

---

## Where the repo lives

The repo is at `d:\Practice-EKS` on Windows, which WSL sees as
`/mnt/d/Practice-EKS`. Both point at the same files, so you can edit in a
Windows editor and run in WSL.

**Trade-off to know about:** `/mnt/d` is the Windows filesystem seen through a
translation layer, so it is noticeably slower than WSL's own disk. You saw this
already — `npm install` for the frontend took 56s on `/mnt/d` versus 17s on
native Windows. It is fine for this project, but if a build ever feels
painfully slow, that is why. In a real job, keep repos in `~/` (the Linux
filesystem) and it is fast again.

---

## Current state of your machine

| Tool | Version | How it got there |
|------|---------|------------------|
| Ubuntu | 24.04.1 LTS | WSL2, kernel 6.18 |
| node | v24.19.0 | nvm (see below) |
| npm | 11.17.0 | comes with node |
| docker | 29.1.2 | Docker Desktop, WSL integration |
| aws | 2.32.25 | already installed |
| kubectl | v1.34.2 | already installed |
| git | 2.43.0 | Ubuntu package |
| terraform | — | Phase 3 |
| helm | — | Phase 6 |

---

## Node.js via nvm

Ubuntu's own package repository only ships **Node 18**, which is too old for
this project. So we use **nvm** (Node Version Manager).

### Why nvm instead of `apt install nodejs`

1. **No `sudo` needed.** It installs into `~/.nvm`, entirely in your home
   directory. Nothing system-wide to break.
2. **You can switch versions per project.** Real value for a DevOps engineer:
   if a service's Dockerfile says `FROM node:20-alpine`, you run `nvm use 20`
   locally and reproduce its behaviour exactly. Debugging "works on my machine"
   problems usually starts here.
3. **`.nvmrc`.** This repo has a `.nvmrc` file containing `24`. Run `nvm use`
   with no arguments in the repo and it reads that file and switches for you.
   The Node version is now pinned *in Git*, next to the code — the same idea as
   pinning an image tag instead of using `latest`.

### What was installed

```bash
# 1. Install nvm itself
curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash

# 2. Reload the shell so the `nvm` command exists
#    (the installer appends lines to ~/.bashrc)
source ~/.bashrc

# 3. Install Node 24 and make it the default for new terminals
nvm install 24
nvm alias default 24
```

### Useful nvm commands

```bash
nvm ls              # versions installed locally
nvm ls-remote --lts # versions available to install
nvm use 20          # switch this terminal to Node 20
nvm use             # switch to whatever .nvmrc says
nvm alias default 24
```

---

## One thing that will bite you: two Node installations

Node is now installed **twice** on this machine:

- Windows — `C:\Program Files\nodejs` (installed first, before we moved to WSL)
- WSL — `~/.nvm/versions/node/v24.19.0`

These are separate programs with separate `node_modules`. **They are not
interchangeable**, because many npm packages contain a compiled binary built
for one specific operating system.

We hit this for real: `node_modules` was first installed from Windows, so npm
pulled `@esbuild/win32-x64` — a Windows `.exe`. Running Vite from WSL would
have failed with something like *"You installed esbuild for another platform"*.
The fix was to delete `node_modules` and `package-lock.json` and reinstall from
inside WSL, which pulled `@esbuild/linux-x64`.

> **Rule:** never share a `node_modules` folder between Windows and WSL.
> If you switch, delete it and reinstall.
>
> **This is exactly why containers exist.** An image pins the OS, the Node
> version and the compiled binaries together, so "works on my machine" becomes
> "works everywhere". You just experienced the problem Docker solves — keep
> that story, it is a genuinely good interview answer.

**From now on, ignore the Windows Node entirely.** Use the WSL terminal only.

---

## Verify your setup

Open a **new** WSL terminal and run:

```bash
cd /mnt/d/Practice-EKS
node --version      # v24.19.0
npm --version       # 11.17.0
docker info --format '{{.ServerVersion}}'
kubectl version --client
aws --version
git --version
```

If `node` says v18, your terminal has not loaded nvm. Run `source ~/.bashrc`,
or just close and reopen the terminal.

---

## Git identity in WSL

WSL's git is a different installation from Windows' git, so it needs its own
identity:

```bash
git config --global user.name  "Akash Sahu"
git config --global user.email "akash.sahu@skan.ai"
```

---

## Tools we install later (deliberately not now)

We install each tool in the phase where you first need it, so you always know
*why* it is on your machine.

| Tool | Phase | Install (no sudo — single static binary into `~/.local/bin`) |
|------|-------|--------------------------------------------------------------|
| terraform | 3 | download zip from HashiCorp, unzip, move to `~/.local/bin` |
| helm | 6 | `curl -fsSL https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 \| bash` |
| eksctl | optional | download tarball from GitHub releases |

---

## AWS account setup (needed from Phase 3)

1. Create an AWS account. **Set a $10 billing budget alert before anything else.**
2. In IAM, create a user for yourself — do **not** use the root account daily.
3. Attach `AdministratorAccess` for practice. (In a real job you would scope
   this down, and an interviewer may ask you about least privilege.)
4. Create an access key for that user.
5. Configure the CLI **in WSL**:

   ```bash
   aws configure
   # AWS Access Key ID     : AKIA...
   # AWS Secret Access Key : ...
   # Default region name   : ap-south-1        (Mumbai)
   # Default output format : json
   ```

6. Confirm who you are:

   ```bash
   aws sts get-caller-identity
   ```

   This prints your account ID and the ARN of the identity in use. It is the
   fastest way to answer "am I logged in, and as who?" — the AWS equivalent of
   `kubectl config current-context`.

### Where the credentials live

`aws configure` writes plain-text files in your **WSL home**:

- `~/.aws/credentials` — key and secret
- `~/.aws/config` — region and output format

These are outside the repo, and `.gitignore` blocks `.aws/` as a second line of
defence. **Never commit AWS keys.** Bots scan public GitHub for leaked keys
within minutes and will mine crypto on your account.

---

## Interview note

> **Q: How does an application running in EKS get AWS permissions?**
>
> Not with an access key. You use **IRSA** — IAM Roles for Service Accounts.
> The Pod's ServiceAccount is annotated with an IAM role ARN; EKS projects a
> short-lived OIDC token into the Pod; the AWS SDK exchanges that token for
> temporary credentials via `sts:AssumeRoleWithWebIdentity`. No long-lived
> secret is ever stored in the cluster, and credentials rotate automatically.
>
> We build this in Phase 7.
