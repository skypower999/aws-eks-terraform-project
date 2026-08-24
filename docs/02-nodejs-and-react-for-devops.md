# 02 — Node.js and React for a DevOps engineer

You do not need to become a frontend developer. You need enough to read the
code, build it, containerize it, and debug it when a Pod crashes. That is
about 20% of the language. This document is that 20%.

---

## Part 1 — Node.js

### What it is

Node.js runs JavaScript **outside the browser**, on a server. So the same
language is used on both sides. Node is a single binary, like `python` or `java`.

```powershell
node server.js      # run one file
```

### npm and package.json

`npm` is the package manager — think `pip`, `apt`, or `maven`.

`package.json` is the project manifest. It declares the name, the scripts you
can run, and the libraries you depend on.

```json
{
  "name": "task-api",
  "type": "module",
  "scripts": {
    "start": "node src/server.js",
    "dev":   "node --watch src/server.js"
  },
  "dependencies": {
    "express": "^4.21.2"
  }
}
```

- `npm install` reads `package.json`, downloads libraries into `node_modules/`,
  and writes `package-lock.json`.
- `package-lock.json` pins the **exact** version of every library, including
  the libraries of libraries. **Commit it.** It is what makes builds repeatable.
- `npm run dev` runs the `dev` script. `npm start` is a shortcut for `npm run start`.

### `npm install` vs `npm ci` — this matters for Docker

| Command | Behaviour | Use where |
|---------|-----------|-----------|
| `npm install` | May update the lock file if versions drift | Your laptop |
| `npm ci` | Deletes `node_modules`, installs **exactly** what the lock file says, fails if the lock file and `package.json` disagree | **CI pipelines and Dockerfiles** |

> **Interview question:** *Why use `npm ci` in a Dockerfile?*
> Because the image must be reproducible. `npm ci` guarantees the same
> dependency tree every time, and it is faster because it skips resolution.

### `dependencies` vs `devDependencies`

- `dependencies` — needed to **run** the app in production (e.g. `express`).
- `devDependencies` — needed only to **build or test** (e.g. `vite`, `eslint`).

In a production image you install with `npm ci --omit=dev` to keep the image
small and to reduce the number of packages a vulnerability scanner can flag.
You will care about this — it is exactly the vuln-remediation work you do at work.

### `type: module` — two module systems

JavaScript has two ways to import code. You will see both.

```js
// ESM (modern) - needs  "type": "module"  in package.json
import express from 'express';
export function hello() {}

// CommonJS (older)
const express = require('express');
module.exports = { hello };
```

We use **ESM** everywhere in this project. If you ever see
`Cannot use import statement outside a module`, it means `"type": "module"` is
missing from `package.json`.

### The smallest possible server

```js
import express from 'express';

const app = express();

// "When a GET request comes to /hello, run this function"
app.get('/hello', (req, res) => {
  res.json({ message: 'hi' });
});

app.listen(3000, () => console.log('listening on 3000'));
```

- `req` — the incoming request (URL, headers, body)
- `res` — the response you send back (`res.json(...)`, `res.status(404)`)
- `app.listen(port)` — opens the TCP port and blocks forever

### Async / await — the one syntax that confuses everyone

JavaScript never waits. A slow operation (database call, HTTP call) returns a
**Promise** — a placeholder for a value that will arrive later.

```js
// "Wait for this to finish before moving to the next line"
const user = await db.findUser(id);
console.log(user.name);
```

`await` only works inside a function marked `async`. That is the whole rule.

### Environment variables

```js
const port = process.env.PORT || 3000;
```

`process.env` is how Node reads environment variables. This is the single most
important line for you as a DevOps engineer, because it is the bridge between
your **Kubernetes ConfigMap / Secret** and the application code.

> **Rule:** configuration comes from the environment, never hard-coded.
> This is factor III of the Twelve-Factor App. Interviewers ask about it.

---

## Part 2 — React

### What it is

React builds the user interface in the browser. You write **components** —
functions that return HTML-looking markup — and React updates the real page
when data changes.

```jsx
function Greeting() {
  return <h1>Hello</h1>;
}
```

That HTML-inside-JavaScript is called **JSX**. The browser cannot read JSX, so
a build tool converts it to plain JavaScript. Our build tool is **Vite**.

### The two things that actually matter to you

**1. React is a *build*, not a *runtime*.**

```powershell
npm run build     # produces a  dist/  folder
```

`dist/` contains plain `.html`, `.js` and `.css` files. **No Node.js is needed
to serve them.** Any web server works — nginx, S3, CloudFront.

> **Interview question:** *How do you containerize a React app?*
> Multi-stage build. Stage 1 uses a `node` image to run `npm run build`.
> Stage 2 uses a tiny `nginx` image and copies only `dist/` into it.
> The final image has no Node.js, no `node_modules`, and is ~50 MB instead of ~1 GB.
> We do exactly this in Phase 2.

**2. The frontend runs in the *user's browser*, not in your cluster.**

This has a consequence that trips up almost everyone the first time:

```
Browser  ──►  http://my-app.com/api/tasks   ✅ works
Browser  ──►  http://backend:3000/api/tasks  ❌ fails
```

`backend` is a Kubernetes **Service** name. It only resolves inside the
cluster. The user's browser has never heard of it. So the frontend must call a
URL that is reachable from the public internet — which is why in Phase 6 we put
**both** the frontend and the backend behind one Ingress and route by path:

```
/       ──►  frontend Service
/api    ──►  backend Service
```

Then the browser calls `/api/tasks` on the same origin, and no CORS is needed either.

### Two pieces of React syntax you will see in our code

```jsx
// useState - a value the component remembers between redraws
const [tasks, setTasks] = useState([]);
//     ^current  ^setter        ^initial value
// Calling setTasks(newValue) redraws the component.

// useEffect - run this code after the component appears on screen
useEffect(() => {
  fetchTasks();
}, []);          // empty [] means "run once, on first appearance"
```

That is genuinely enough to follow this project.

---

## Quick reference

| I want to... | Command |
|--------------|---------|
| Install dependencies (laptop) | `npm install` |
| Install dependencies (CI/Docker) | `npm ci` |
| Install prod dependencies only | `npm ci --omit=dev` |
| Run the backend | `npm start` |
| Run the frontend dev server | `npm run dev` |
| Build the frontend for production | `npm run build` |
| Add a library | `npm install <name>` |
| Add a build-only library | `npm install -D <name>` |
| List what is outdated | `npm outdated` |
| Check for known vulnerabilities | `npm audit` |
