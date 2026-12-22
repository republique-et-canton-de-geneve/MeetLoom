# MeetLoom

Plan a meeting or workshop minute by minute, run it with a shared timer, and send participants a live agenda that never contains your private notes. MeetLoom is free, runs on your own server, and works in English and French.

[![CI](https://github.com/republique-et-canton-de-geneve/MeetLoom/actions/workflows/ci.yml/badge.svg)](https://github.com/republique-et-canton-de-geneve/MeetLoom/actions/workflows/ci.yml)
[![Security](https://github.com/republique-et-canton-de-geneve/MeetLoom/actions/workflows/security.yml/badge.svg)](https://github.com/republique-et-canton-de-geneve/MeetLoom/actions/workflows/security.yml)

![A session in progress: the current activity, its countdown and the expected end, above an agenda with notes only the team can read](docs/images/running-session.png)

[Try it](#try-it) · [Install it for a team](#install-it-for-a-team) · [Configure it](#configuration) · [User guide](docs/user-guide.md) · [Changelog](CHANGELOG.md)

## What you can do

- **Plan.** Build the agenda from blocks. Change one duration and every later time follows. Group blocks, run parallel rooms, lock a start time, span several days, and add your own columns for materials, instructions or speaker notes.
- **Run.** The timer shows what comes now, how long is left and when you will finish. Keep it above your slides in a small always-on-top window, hear a sound before time runs out, then compare planned and actual durations.
- **Share.** Visitors open a link or scan its QR code, without an account, and follow the session live. You choose the days, pages and expiry date, and which columns they may read. The server removes everything else before sending the page.
- **Work together.** Invite editors, facilitators and viewers. Changes made at the same time are merged, real conflicts are shown instead of overwritten, and earlier versions can be restored. Discuss with the team or with visitors, and mention a colleague.
- **Wrap up.** Collect answers with forms, including a ready-made session rating (ROTI). Export to PDF, Word, PowerPoint or CSV. Close the session to freeze it and count it in the report.
- **Improvise.** Drop an Outlook or calendar invitation on the home page to start a countdown at once, without an account.

| On top of your slides                                                                                                                    | On a visitor's phone                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| <img src="docs/images/always-on-top.png" width="480" alt="The always-on-top window: current activity, countdown, progress and controls"> | <img src="docs/images/visitor-phone.png" width="240" alt="The visitor page on a phone: live countdown, expected end and the public agenda"> |

## Try it

### On your computer

You need Git and [Node.js 24](https://nodejs.org/). There is no database to install.

```bash
git clone https://github.com/republique-et-canton-de-geneve/MeetLoom.git
cd MeetLoom
cp .env.example .env
npm ci
npm run build
npm start
```

Open <http://127.0.0.1:3000> and create the first account: it becomes the administrator. No account or password is preinstalled. On the dashboard, **Explore an example** creates an agenda you can edit and run straight away.

Everything is stored in `data/meetloom.sqlite`.

### With Docker

Docker Compose runs the application with PostgreSQL. Copy `.env.example` to `.env`, then set `POSTGRES_PASSWORD` and `BOOTSTRAP_TOKEN` to two different random values. `openssl rand -hex 32` prints one.

```bash
docker compose up --build -d
```

Open <http://localhost:3000>. The first screen asks for the **Installation key**: enter your `BOOTSTRAP_TOKEN`.

### Online

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/republique-et-canton-de-geneve/MeetLoom)

The button creates a free demo in your Render account. **Its data is temporary** and can disappear at any restart: use it to look around, not for real agendas. The [Render guide](docs/render.md) explains how to create the first account and keep data.

## Install it for a team

One container image serves the interface and the API on port 3000. PostgreSQL holds all the data, so there is no file storage, cache or queue to run beside it. The server contacts no other service unless you configure one.

| Where      | How                                                                                                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OpenShift  | One script creates the secrets, PostgreSQL, two application pods and the HTTPS route, then checks that the application answers. See the [deployment guide](docs/deployment.md#3-install-for-the-first-time). |
| Kubernetes | Use the manifests in [`k8s`](k8s/README.md) with your own Ingress. See [what to adapt](docs/deployment.md#customization-and-local-trials).                                                                   |
| One server | Run Docker Compose behind your HTTPS proxy. In `.env`, set `APP_ORIGIN` to the public address and `COOKIE_SECURE=true`. In `compose.yaml`, set `TRUST_PROXY` to the number of proxies.                       |

Each [release](https://github.com/republique-et-canton-de-geneve/MeetLoom/releases) provides the installation files, the image reference (`meetloom-image.json`) and the list of included software.

Before you open it to users:

- Serve it over HTTPS.
- Decide who may join. Once the first account exists, **anyone who can reach the sign-in page can create an account**. Limit this to your email domains, or turn it off, in **Account & team → Installation settings**.
- Back up PostgreSQL and test a restore.

## Configuration

Settings are environment variables. The server also reads a `.env` file, and real environment variables win over it. On OpenShift they live in [ConfigMaps and Secrets](docs/deployment.md#secrets-and-configuration). Docker Compose passes only the variables listed in `compose.yaml`: add the others there.

### Application

| Variable               | Default                | Purpose                                                                                                                           |
| ---------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`             | unset                  | `production` makes `APP_ORIGIN` and `BOOTSTRAP_TOKEN` mandatory. The container image sets it.                                     |
| `APP_ORIGIN`           | unset                  | Public address without a path, such as `https://meetloom.example.org`.                                                            |
| `BOOTSTRAP_TOKEN`      | unset                  | Installation key asked once, to create the first account.                                                                         |
| `DATABASE_URL`         | unset                  | PostgreSQL connection string. Without it, the application uses SQLite.                                                            |
| `SQLITE_PATH`          | `data/meetloom.sqlite` | SQLite file, for a single instance.                                                                                               |
| `HOST`, `PORT`         | `0.0.0.0`, `3000`      | Listening address. `.env.example` limits it to your computer.                                                                     |
| `COOKIE_SECURE`        | `true` in production   | Sends sign-in cookies over HTTPS only. Set `false` only for a local trial over HTTP.                                              |
| `TRUST_PROXY`          | `0`                    | Number of trusted proxies in front of the application, so that rate limits see real client addresses.                             |
| `APP_PUBLIC_URL`       | unset                  | [Second address with a path](docs/deployment.md#second-url-behind-a-path-stripping-proxy), behind a proxy that removes this path. |
| `AGENDA_IMPORT_ORIGIN` | unset                  | [Another web application](docs/deployment.md#agenda-import-from-a-sibling-origin) allowed to create agendas.                      |
| `NODE_EXTRA_CA_CERTS`  | unset                  | PEM file of an internal certificate authority. Node.js reads it before `.env`, so set it in the real environment.                 |

### Optional services

Nothing here is needed: the rest of the application works the same without it.

| Variable                                              | Default           | Purpose                                                                                                                                                                             |
| ----------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LLM_BASE_URL`, `LLM_MODEL`                           | unset             | Address (usually ending in `/v1`) and exact model name of any OpenAI-compatible server: vLLM, Ollama, LiteLLM, Azure OpenAI and others. See [AI and import](docs/ai-and-import.md). |
| `LLM_API_KEY`                                         | unset             | Key for that server, if it needs one.                                                                                                                                               |
| `LLM_VISION_MODEL`                                    | unset             | Vision model on the same server, to read an agenda from an image.                                                                                                                   |
| `LLM_ALLOW_SELF_SIGNED`                               | `false`           | Accepts the AI server's certificate without checking it. Prefer `NODE_EXTRA_CA_CERTS`.                                                                                              |
| `AI_TIMEOUT_MS`, `AI_MAX_RESPONSE_BYTES`              | `30000`, `100000` | Longest wait for an AI answer (up to 300000) and largest answer accepted (up to 1000000).                                                                                           |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | unset             | Sign-in through your organization's identity provider. See [sign-in and email](docs/services-auth-mail.md).                                                                         |
| `OIDC_ACCOUNT_POLICY`                                 | `existing`        | Who can sign in that way: people with an `existing` account, `invited` people too, or everyone (`automatic`).                                                                       |
| `OIDC_AUTO_LOGIN`                                     | `false`           | Starts that sign-in without a click.                                                                                                                                                |
| `SMTP_HOST`, `SMTP_FROM`                              | unset             | Mail server and sender address, for password recovery, invitations, notifications and reminders.                                                                                    |
| `SMTP_PORT`, `SMTP_SECURE`                            | `587`, `false`    | With `false`, STARTTLS is required. Use `465` and `true` for direct TLS.                                                                                                            |
| `SMTP_USER`, `SMTP_PASSWORD`                          | unset             | Mail server credentials: set both or neither.                                                                                                                                       |
| `SMTP_SCHEDULED`                                      | `true`            | `false` stops digests and reminders and keeps the other emails.                                                                                                                     |

### Operations

| Variable              | Default                      | Purpose                                                                                        |
| --------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------- |
| `BACKUP_SCHEDULER`    | `true`                       | `false` stops scheduled backups on this server.                                                |
| `DATA_ARCHIVE_MAX_MB` | `100`                        | Largest data import or restore, once decompressed (up to 2048).                                |
| `LOG_RETENTION_DAYS`  | `14`                         | How long administrators can read server messages (up to 365).                                  |
| `FEEDBACK_ISSUES_URL` | this project's GitHub issues | Where administrators can forward problem reports. Set it to an empty value to remove the link. |

## Keep it running

- **Update:** replace the image. The database schema updates itself at startup, and the two OpenShift pods are replaced one at a time so that sessions continue. See [updating](docs/deployment.md#4-update-after-a-new-release) and [rolling back](docs/deployment.md#5-roll-back).
- **Back up:** the application saves a snapshot every night and keeps 14. In **Account & team → Backups and data**, an administrator can recover one session or restore everything. These snapshots are stored in the same database, so [back up PostgreSQL](docs/operations.md#back-up-and-restore) as well.
- **Move:** the same page exports all data to an encrypted file that another installation can import.
- **Watch:** `/api/health` says that the process responds and `/api/ready` that the database does. Administrators read current activity, server logs and users' problem reports in the application.

## Documentation

| You want to…                                       | Read                                                             |
| -------------------------------------------------- | ---------------------------------------------------------------- |
| Prepare, share and run a session                   | [User guide](docs/user-guide.md)                                 |
| Start a countdown from an invitation               | [Quick meetings](docs/quick-meetings.md)                         |
| Organize workspaces, folders and finished sessions | [Workspaces and recovery](docs/workspaces-and-lifecycle.md)      |
| Produce a PDF, Word or PowerPoint file             | [Exports](docs/exports.md)                                       |
| Use AI or import a document                        | [AI and import](docs/ai-and-import.md)                           |
| Connect an AI client to chosen sessions            | [MCP connector](docs/mcp.md)                                     |
| Install, publish or update the application         | [Deployment](docs/deployment.md), [Render demo](docs/render.md)  |
| Back up, restore and troubleshoot                  | [Operations](docs/operations.md)                                 |
| Set up organizational sign-in and email            | [Sign-in and email](docs/services-auth-mail.md)                  |
| Check what has been verified and what has not      | [Status and known limits](docs/status.md)                        |
| Understand or change the code                      | [Architecture](ARCHITECTURE.md), [Contributing](CONTRIBUTING.md) |

## Good to know

- Anyone who has a visitor link can open it until it expires or you revoke it. Revoking it cannot take back what was already read or exported.
- Every member of a session can read its team columns, viewers included.
- Pages refresh every three seconds. Two people can edit the same agenda, but not type in the same field at once.
- The always-on-top window needs Chrome or Edge on a computer. Other browsers open an ordinary window. Try it with your slides before an important session.
- There is no library of reusable blocks, and files cannot be attached to blocks.

## Contribute

```bash
npm run dev          # API on port 3000, reloads on change
npm run dev:client   # interface on http://127.0.0.1:5173, in a second terminal
npm run check        # types, tests and build
npm run test:e2e     # browser journeys
```

[CONTRIBUTING.md](CONTRIBUTING.md) explains the rules and [AGENTS.md](AGENTS.md) adds those for coding agents. Report a bug or an idea in [GitHub issues](https://github.com/republique-et-canton-de-geneve/MeetLoom/issues), and a vulnerability as described in [SECURITY.md](SECURITY.md).

**Developed with AI.** The code, tests and documentation are written by AI coding agents (OpenAI Codex, then Anthropic Claude Code), directed, reviewed and accepted by a human maintainer. Automated tests, browser journeys and security scans run on every change before it reaches `main`. Review the project as you would any other before deploying it.

## License

[Unlicense](LICENSE): use it for any purpose, without conditions. Dependencies keep their own licenses.
