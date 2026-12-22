# Operating MeetLoom

This guide is for the person who keeps MeetLoom running: checks, backups, updates, limits, logs. For installation, see the [deployment guide](deployment.md).

Examples use the development namespace `meetloom-dev`; replace it with `meetloom-prod` for production. You run these commands yourself, never CI. Administrator pages are under **Account & team**, **Mon compte & équipe** in the French interface.

## Check the installation

```bash
oc -n meetloom-dev get deployments,pods,svc,route,pvc
oc -n meetloom-dev rollout status deployment/meetloom
oc -n meetloom-dev logs deployment/meetloom --tail=100
oc -n meetloom-dev exec deployment/meetloom -- node -e "fetch('http://127.0.0.1:3000/api/ready').then(async r=>{console.log(r.status);process.exit(r.ok?0:1)})"
```

`/api/health` confirms that the process responds; `/api/ready` also checks the database. Neither depends on the optional LLM, so an LLM outage never takes the application out of service.

The installed version appears at the bottom of every account's **Account & team** page and, for administrators, in **Current activity**. Release images carry it in `APP_VERSION` and `APP_REVISION`; other builds use the version of `package.json`.

| Symptom                 | Check                                                                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ImagePullBackOff`      | Published image reference, registry access, and ServiceAccount pull secret                                                                                                           |
| PVC `Pending`           | Default storage class, quota, and available capacity                                                                                                                                 |
| Pod rejected by an SCC  | No manually added UID, unprivileged policy, and a compatible PostgreSQL image                                                                                                        |
| Cookie/session rejected | HTTPS, exact `APP_ORIGIN`, Route, and trusted proxy count                                                                                                                            |
| Readiness failure       | Application/database logs, `DATABASE_URL`, DNS, and PostgreSQL network access                                                                                                        |
| AI features missing     | `LLM_BASE_URL` and `LLM_MODEL` in the ConfigMap, restart after changes ([Connect an LLM](deployment.md#connect-an-llm))                                                              |
| Certificate error       | Internal CA mounted and `NODE_EXTRA_CA_CERTS` set, or `LLM_ALLOW_SELF_SIGNED=true` for the LLM only ([Internal certificate authority](deployment.md#internal-certificate-authority)) |
| No password recovery    | SMTP settings in `meetloom-services`, restart after changes ([guide](services-auth-mail.md#openshift--kubernetes))                                                                   |

## Back up and restore

MeetLoom has two levels of backup. Use both.

### Application backups (administrators, in the browser)

**Account & team → Backups and data**, for administrators:

- **Scheduled backups:** off, once or twice a day at chosen times (default: every day at 02:00, Europe/Zurich), keeping the last 14 by default (1 to 60). Only one pod takes each backup, even with several running. `BACKUP_SCHEDULER=false` stops the scheduler on a server.
- **Restore points:** created by hand (for example "Before the acceptance test"), kept until deleted, 50 at most.
- **Recover a session:** open a backup, pick a session, **Restore as a copy**. The session comes back as a new copy for its owner, next to the current one, and nothing else changes. Use this when someone deleted or broke an agenda.
- **Restore everything:** replaces all data with the backup, after an automatic **safety backup** of the current state (the last 5 are kept), so a restore can itself be undone. It asks for the administrator's password and for the word REPLACE (REMPLACER in the French interface). Everyone is signed out.
- **Download:** saves a backup as an encrypted file that another installation can import.

These backups are compressed snapshots stored **in the application database** (`app_backups`). They undo mistakes. They do not protect against losing the database volume: keep the PostgreSQL backups below for that. Each backup takes roughly the size of the data compressed; the list shows each one's size.

### Moving all data between installations (export and import)

To copy production into development, or to move to another OpenShift project or cluster:

1. On the source, as an administrator: **Backups and data → Export…**. Enter your password and an encryption passphrase (12 characters or more). The browser downloads `meetloom-<date>.mldx`.
2. On the target, as an administrator: **Import…**, choose the file, enter the passphrase, your password and the word REPLACE.
3. The target's data is replaced in one transaction (all or nothing), after a safety backup of its previous state. Everyone is signed out; sign in with an account **from the imported data** (production accounts and passwords, when copying production).

| Moves with the file                                                         | Stays behind                                            |
| --------------------------------------------------------------------------- | ------------------------------------------------------- |
| Accounts with their password hashes, workspaces, invitations and MCP tokens | Sign-ins and password recovery links                    |
| Sessions with their versions, past runs, discussions, forms and responses   | Presence and the list of visitor links being followed   |
| Notifications, problem reports, AI conversations and settings               | The outgoing mail queue and the server logs             |
| Visitor links, which keep working under the new address                     | The backups themselves: each installation keeps its own |

The imported settings replace those of the target, including who may create an account, the announcement and the backup schedule: check them after the import. The audit trail of the target is kept, and the imported entries are added to it. An imported visitor link still opens, but **Show link** cannot display its address any more: it is sealed with a key that never leaves the source. **New address** replaces it.

Safety rules:

- The file holds all data, including password hashes and private notes. It is encrypted (AES-256-GCM, key derived from the passphrase with scrypt): without the passphrase it cannot be read, and any modification is refused. Send the passphrase through another channel than the file.
- Export, import, restore and download need an administrator, their password (accounts signed in through OIDC are not asked) and are written to the audit trail. Import and restore also need the typed confirmation.
- A development copy of production contains real people's addresses. If development has SMTP configured, disable it (or set `SMTP_SCHEDULED=false`) before importing, so development does not send reminders to them. Apply your organization's rules for personal data in test environments.
- The largest archive accepted is 100 MB once decompressed (`DATA_ARCHIVE_MAX_MB`). The archive is processed in memory: for larger data, raise the pod memory limit accordingly, or move the data with `pg_dump` below.
- The target must run the same MeetLoom version as the source, or a newer one. An archive from a newer version is refused rather than truncated.

### PostgreSQL backups (operator)

For managed PostgreSQL, use the platform's backup mechanism and regularly test restoration. For the bundled database, a logical backup can be extracted from Bash as follows:

```bash
PG_POD=$(oc -n meetloom-dev get pod -l app.kubernetes.io/name=meetloom-postgresql -o jsonpath='{.items[0].metadata.name}')
oc -n meetloom-dev exec "$PG_POD" -- sh -c 'PGPASSWORD="$POSTGRESQL_PASSWORD" pg_dump -h 127.0.0.1 -U "$POSTGRESQL_USER" -d "$POSTGRESQL_DATABASE" -Fc -f /tmp/meetloom.dump'
oc -n meetloom-dev cp "$PG_POD:/tmp/meetloom.dump" ./meetloom.dump
oc -n meetloom-dev exec "$PG_POD" -- rm -f /tmp/meetloom.dump
```

Keep the copy outside the cluster and apply your organization's retention rules. The dump contains agendas, accounts, and private data; encrypt it and restrict access. `oc cp` requires `tar` in the database image; if unavailable, use the platform's backup tooling. Also retain the image version/digest and settings needed for restoration, with secrets in your secrets manager.

Test restoration in a separate project first. Prepare a compatible empty database, copy the dump into its pod, then use `pg_restore --no-owner` with its user and database. Check sign-in, several agendas, permissions, and shared links. Restoring into a live database requires a planned shutdown and data replacement procedure, not simply reapplying manifests.

For local SQLite, stop the application before copying `meetloom.sqlite` and any WAL/SHM files, or use the SQLite backup API. Copying only the main file during a write is not a reliable backup procedure. A persistent Docker volume does not replace an external backup.

## Update and roll back

1. Check **Account & team → Current activity** as an administrator: installed version and sessions in progress (timers, editors, visitor links followed in the last three minutes). Prefer a moment without a live session.
2. Record the current image with `oc -n meetloom-dev get deployment meetloom -o jsonpath='{.spec.template.spec.containers[0].image}'`.
3. Take a backup and read any migration instructions.
4. Rerun the installer of the new version with its image, or change only the `app` image when the release does not change the manifests: see [update after a new release](deployment.md#4-update-after-a-new-release). Both keep the secrets, the configuration and the database volume.
5. Check readiness, the version shown in **Current activity**, then sign-in, agenda opening, a visitor link, and the timer in a browser.

If the version is incompatible, restore the previous image with `oc set image` or the console. An older image may not be able to read a migrated schema: data rollback then requires the backup and corresponding migration procedure. The application updates pod by pod without interruption; only a change to the PostgreSQL manifest restarts the database briefly (release notes say so).

Editing the PostgreSQL password Secret is not a complete rotation. Change the password in PostgreSQL and then in `DATABASE_URL` as a coordinated operation. Secrets/ConfigMaps are injected as environment variables, so applying their changes is insufficient: restart affected pods. The installer never performs an implicit rotation.

## Network and private data

The Route terminates TLS and redirects HTTP to HTTPS. Route-to-pod networking depends on platform policy; if end-to-end encryption is required, prepare an overlay with re-encrypt termination and server certificates.

`k8s/optional/database-networkpolicy.yaml` is not applied automatically. It restricts PostgreSQL ingress to application pods in the namespace, provided no other NetworkPolicy already grants broader access. Before using it:

```bash
oc -n meetloom-dev get networkpolicy -o yaml
oc -n meetloom-dev apply -f k8s/optional/database-networkpolicy.yaml
```

Then verify that an application pod can reach the database and a pod without the application label cannot, using a diagnostic image approved by your organization. A NetworkPolicy's presence alone does not prove isolation. Platform network rules must preserve outbound access to the LLM, external PostgreSQL, and DNS.

Treat visitor sharing as read access for anyone holding the link. Revoke links that are no longer needed. Column privacy is enforced through server projections; an export or public presentation view must never retrieve hidden organizer fields.

## Rate limits and proxy configuration

Limits are counted in memory, by each server instance:

| Scope                                                               | Budget                    | Counted per     |
| ------------------------------------------------------------------- | ------------------------- | --------------- |
| All of `/api`, except the two probes (flood guard)                  | 12,000 per minute         | Network address |
| All of `/api`, for signed-in users                                  | 1,200 per minute          | Account         |
| First setup, sign-in, sign-up, password change, accepting an invite | 20 per 15 minutes, shared | Network address |
| Sign-in through OIDC                                                | 20 per 15 minutes         | Network address |
| Password recovery: asking for a link, then using it                 | 10 per 15 minutes each    | Network address |
| Saving one's profile or deleting one's account                      | 20 per 15 minutes, shared | Account         |
| Backups, export, import and restore                                 | 30 per 15 minutes, shared | Account         |
| AI requests, by feature; file import                                | 10 to 20 per minute       | Network address |
| Answers to a form                                                   | 1,000 per 10 minutes      | Network address |
| Visitor comments                                                    | 20 per minute             | Network address |
| MCP connectors                                                      | 120 per minute            | Network address |
| Problem reports                                                     | 10 per hour               | Account         |

Beyond a budget, the server answers HTTP 429 with `RATE_LIMITED`; honor `Retry-After` before retrying. IPv6 addresses are grouped by `/56` subnet.

People behind the same public address share its budgets. The general one leaves room for a meeting room of several hundred visitors whose pages refresh every three seconds (see the [load test](../loadtest/README.md)). The one for form answers lets the whole room answer at once. The one for visitor comments is much smaller: if many people comment within the same minute from one address, some of them have to try again a moment later.

What visitors can store is limited too. A published form keeps at most 5,000 responses and 100 MiB of answers and images, then answers `FORM_FULL` until responses are deleted. A visitor link keeps at most 2,000 comments, then answers `VISITOR_COMMENT_LIMIT`.

Set `TRUST_PROXY` to the actual number of trusted proxies: the default is `0`, and the supplied OpenShift manifests use `1`. The proxy must replace forwarding headers sent by clients, and clients must not be able to bypass it. With a wrong count or a forgeable `X-Forwarded-For`, limits per address no longer mean anything.

Restarting the application resets the counters. With the two pods of the OpenShift manifests, a client spread across both can reach at most twice each limit (the router usually keeps a browser on one pod).

## Reading the audit trail

Administrator actions are recorded in the `audit_events` table:

- `installation.setup`;
- `settings.signup`, `settings.sound`, `settings.announcement`, `settings.backups`;
- `account.invite`, `account.update` (enable, disable, administrator right), `account.access-revoke`, `account.reset` (a password-reset link was issued; the link itself is never stored);
- `backup.create`, `backup.delete`, `backup.download`, `backup.restore`, `backup.restore-session`;
- `data.export`, `data.import`.

Each row holds the time, the acting account, the target, the client IP address and a small JSON detail. Rows older than 400 days are removed when new events are written. There is no screen for it; read it with SQL, for example from the PostgreSQL pod:

```bash
oc -n meetloom-dev exec deploy/meetloom-postgresql -- \
  psql -U meetloom -d meetloom -c \
  "SELECT a.at, a.action, u.email AS actor, a.target, a.detail, a.ip FROM audit_events a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.at DESC LIMIT 50"
```

The application offers no path to change or delete rows; the database does not enforce it, so restrict direct database access accordingly.

## Server logs

Administrators read the server messages of every pod in **Account & team → Logs**, without access to the cluster: failed requests (method, path, error and cause), SMTP failures (error codes), LLM connection problems (`AI service …`), failed scheduled backups and startups. The same lines go to the standard output, so `oc logs` and log collectors keep working.

Lines are kept `LOG_RETENTION_DAYS` days (14 by default, at most 20,000 lines) in the `server_logs` table, which is never exported. A request's query string or body is never logged.

## Announcement banner

**Installation settings → Announcement** shows a message at the top of every page, for example before a maintenance. The sign-in page shows it too: keep it free of confidential information. Changes are recorded in the audit trail.

## Problem reports

What people send with **Report a problem** arrives in **Account & team → User feedback**, and is exported with the data. The other administrators receive a notification and, with SMTP, an email; the author is told when the status changes.

The server never calls GitHub: **Create a GitHub issue** opens a draft in the administrator's own browser. `FEEDBACK_ISSUES_URL` sets where that draft goes, in the form `https://github.com/<owner>/<repo>/issues/new` (default: this project's issues). Set it to an empty value to show only **Copy**.

## Emails

Without SMTP, nothing is sent and links are copied by hand. With SMTP configured:

- **Invitations** (account, workspace, session) are sent before the request answers, with a personal link when the person has no account yet. The link is never stored. If sending fails, the person inviting is told and can copy the link; the failure is logged as `SMTP delivery failed`.
- **Limits on invitations.** One account sends at most 50 invitation emails an hour. Someone who already has an account is emailed about the same thing at most every 15 minutes. A new join link is always sent, since it replaces the previous one.
- **Problem reports and status changes** wait in `mail_outbox`, written in the same transaction as the report. Whichever pod claims an email sends it, with up to five attempts one minute apart. An email is dropped when its recipient is no longer entitled to it: administrator rights removed, report emails turned off, account disabled or readdressed. The notification in the application remains in every case.
- **Digests and reminders** follow each person's preferences. `SMTP_SCHEDULED=false` stops them for the whole installation.

`mail_outbox` and the invitation log are not exported with the data. The [services guide](services-auth-mail.md) covers the configuration.

## Background work

Every pod runs the same jobs, and the database makes sure that each task happens once:

| Job              | When                         | What it does                                                                                                                                                                                          |
| ---------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backups          | At the scheduled times       | Takes the scheduled backup and removes the oldest ones                                                                                                                                                |
| Forgotten timers | Every five minutes           | Stops a timer that ran 24 hours past its current step without any change to the session, or stayed paused for 7 days untouched. The organizers are notified; the step counts for its planned duration |
| Emails           | Every minute                 | Sends queued emails, digests and reminders                                                                                                                                                            |
| Logs             | Continuously, then regularly | Stores server messages, removes the old ones                                                                                                                                                          |

The timer check reads only the sessions listed in `active_runs`, a table kept up to date by every save and rebuilt at startup and after a restore or an import. It is not exported.

## Retention, closure, and optional services

Archiving organizes the dashboard without removing existing access. Closing makes the agenda read-only and closes public contributions; deleting immediately removes visitor and collaborator access while retaining a recoverable session for 30 days. Deleted agenda items remain recoverable for 72 hours. Expired sessions are removed in batches when someone opens or uses the trash, not at a precise time. Copies in backups follow their own retention policy. See the [workspace, history, and lifecycle guide](workspaces-and-lifecycle.md).

Schema changes only add to the database. They run at startup, before the server accepts requests. Take a backup before an update all the same, and never reset the database to update the application: it also holds permissions, invitations, visitor links, forms, versions and AI conversations.

When OIDC or SMTP is enabled, add their destinations to the platform's outbound network rules and keep credentials out of Git. After rotating credentials, test OIDC sign-in, account recovery and one email.

## CI and GitHub publication

| Workflow                          | Runs on                                     | What it does                                                                                                                                                                                                                                                                              |
| --------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CI**                            | Pull requests, `main`                       | Lint, unused code, types, tests on SQLite and on PostgreSQL, build, formatting, audit of production dependencies, rendering of the manifests, check of the PowerShell installer and of the Compose file, browser journeys in Chromium. **CI Success** passes only when all of them passed |
| **Security**                      | Pull requests, `main`, every week           | **CodeQL** analyzes the code. **Container scan** starts the image with an arbitrary UID and a read-only root filesystem, then runs Trivy, blocking on high and critical vulnerabilities that have a fix                                                                                   |
| **Release GitHub and Docker Hub** | A published release, or by hand from `main` | Tests that exact commit again, browser journeys included, builds and scans the image, publishes it to Docker Hub, then attaches the SBOM, the digest and the OpenShift archive to the release                                                                                             |
| **Publish test image**            | By hand, on any branch                      | Publishes an image of a branch whose CI passed ([try a branch](deployment.md#try-a-branch-before-merging))                                                                                                                                                                                |
| **Dependabot auto-merge**         | Dependabot pull requests                    | Lets patch updates and minor updates of development dependencies merge once the required checks pass. Everything else waits for a review                                                                                                                                                  |

No workflow deploys anything or has access to a cluster. Publication uses the variable `DOCKERHUB_REPOSITORY` and the secrets `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`; never add OpenShift access to GitHub. Keep the digest and the SBOM of each release, validate the image in development, then promote that same image to production.

### Protect the main branch

A workflow file does not protect a branch by itself. In the GitHub settings, require a pull request and the checks `CI Success`, `CodeQL` and `Container scan` on `main`, and require resolved discussions. Auto-merge relies on these required checks: without them, GitHub refuses it.

A successful CodeQL job does not mean that no alert was found. To block on alerts, add the **Require code scanning results** rule with CodeQL and the severity you choose ([GitHub documentation](https://docs.github.com/en/code-security/how-tos/find-and-fix-code-vulnerabilities/manage-your-configuration/set-merge-protection)). Trivy results are uploaded to the Security tab as well. Enable Dependabot alerts, security updates and secret push protection where they are available.

GitHub Actions are pinned by SHA, so their updates arrive as pull requests too.

## Before announcing an environment

Automated checks do not prove that your cluster admits the pods, pulls the images or provides the storage. In each new environment, check:

- pods running without root, probes green, Route and certificate valid;
- creation of the first administrator, then sign-in with a second account;
- data still there after a restart;
- a backup, and its restoration;
- the LLM, OIDC and SMTP, if you connected them.
