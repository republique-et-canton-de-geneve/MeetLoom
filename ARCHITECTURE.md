# MeetLoom architecture

One Node.js 24 application serves the Express API and the React frontend built by Vite. In production, two application pods share one PostgreSQL database. SQLite lets a single instance start without another service. MeetLoom needs no external cloud service.

```mermaid
flowchart LR
  Browser[React: accounts, editing, visitors] --> API[Express: origin, identity, permissions]
  API --> DB[(Local SQLite or PostgreSQL)]
  API -. selected context .-> AI[Optional OpenAI-compatible LLM]
  API -. configured sign-in .-> OIDC[Optional OpenID Connect]
  API -. authorized notifications .-> SMTP[Optional SMTP]
  MCP[Authorized MCP client] --> API
```

## Modules

| Domain                 | Location                                                                                                  | Responsibility                                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Model and domain logic | `shared/`                                                                                                 | Block trees, scheduling, timer, validation, merging, public projection, rich documents, and content                                |
| API assembly           | `server/app.ts`, `config.ts`, `index.ts`                                                                  | Configuration, identity, effective authorization, sessions, transactional writes with version checks, and shutdown                 |
| Storage                | `server/db.ts`                                                                                            | Shared parameterized SQL, PostgreSQL transactions, SQLite serialization, startup schema lock                                       |
| Protection             | `security.ts`, `quotas.ts`, `audit.ts`, `sealing.ts`                                                      | Hashing, rate limits and request budgets, public-link storage quotas, administrator audit trail, and sealed visitor link addresses |
| Accounts and services  | `accounts.ts`, `oidc.ts`, `mailer.ts`, `public-url.ts`                                                    | Profiles, recovery, revocation, organizational sign-in, optional email, and the second public address                              |
| Organization           | `workspaces.ts`, `folders.ts`, `activity.ts`                                                              | Members and guests, settings, persistent folders, and read markers                                                                 |
| Collaboration          | `participants.ts`, `collaborators.ts`, `comments.ts`, `presence.ts`, `sharing.ts`, `app-notifications.ts` | Invitations, mentions, team and visitor conversations, presence, scoped links, and grouped notifications                           |
| Timer history          | `runs.ts`, `forgotten-runs.ts`                                                                            | Finished runs with the plan they started from, and timers stopped after being left alone                                           |
| History and lifecycle  | `history.ts`, `lifecycle.ts`                                                                              | Versions, activity log, deleted items, closure, and session trash                                                                  |
| Content and transfers  | `content-api.ts`, `transfers.ts`, `export-presets.ts`                                                     | Pages, forms and responses, atomic transfers between agendas, and personal export presets                                          |
| AI and document import | `ai*.ts`, `form-ai.ts`, `export-ai.ts`, `document-*.ts`                                                   | Explicit context, validated structured responses, and bounded temporary extraction                                                 |
| Integrations           | `mcp.ts`, `agenda-import.ts`, `agenda-order.ts`                                                           | MCP tools behind personal tokens, and agendas created or reordered by another application                                          |
| Administration         | `operations.ts`, `version.ts`, `announcement.ts`, `feedback.ts`, `log.ts`, `logs.ts`                      | Sessions in progress, installed version, announcement, problem reports, and server messages                                        |
| Backups and transfer   | `backups.ts`, `snapshot.ts`                                                                               | Scheduled and manual backups, restore, encrypted export/import of all data                                                         |
| Frontend               | `src/`                                                                                                    | Dashboard, editor, public views, and panels loaded for each workflow                                                               |
| Quick meetings         | `src/QuickMeeting.tsx`, `shared/quick-meeting.ts`, `shared/meeting-invitation.ts`                         | Temporary countdowns: a browser worker reads the invitation and nothing reaches the server                                         |
| Deployment             | `Dockerfile`, `k8s/`, `scripts/`                                                                          | Rootless image, generic resources, and operator-managed installation                                                               |

## Scheduling and timer rules

These rules live in `shared/domain.ts`. The browser and the server run the same code.

- A group's duration is the sum of its activities, a parallel block lasts as long as its longest room, and a note takes no time.
- The first block of a day starts at the day's start time. A start time locked later in the day never moves the blocks before it: it leaves a gap or shows an overlap, and the next blocks follow on from it.
- Starting the timer records the planned duration of every step. The schedule deviation compares the time spent, pauses included, with that plan, so extending a block does not hide a delay.
- The countdown uses the block's current duration. Going back to a block resumes it with the time already spent plus the detour.
- A parallel block is one timer step. Extending it adds time to the last activity of its longest room.
- **From scheduled time** uses the day's date, start time and timezone. It counts down to a start still ahead and catches up with one already past. When clocks go back, the first occurrence of an ambiguous time is used; a time skipped when clocks go forward is refused.
- After an automatic advance, extending the previous block returns the timer to it if its new duration covers the current moment.
- Each finished run is kept with its plan and its actual durations. Applying actual durations changes the agenda, never that record.

Size limits are listed on the [status page](docs/status.md#size-limits).

## Documents, permissions, and transactions

An agenda is a versioned JSON document. Its objects have stable identifiers; validation bounds sizes, depth, and references. Saving increments the version only when the previous version matches. History, mentions, and the folder registry participate in the same transaction. Copying or moving between agendas regenerates the necessary identifiers and preserves imported field privacy.

Workspace membership and lifecycle are stored separately. `workspaceId` and `lifecycle` are added to responses from those tables, removed from persistent JSON, and excluded from fields writable by the browser. Effective permissions combine ownership, explicit collaboration, and workspace roles. Owners retain their rights; workspace guests do not gain access to other sessions in that workspace.

Related writes lock the session row before checking closure/deletion. This prevents a form response or comment from being accepted after a concurrent closure. Session, invitation, recovery, sharing, and MCP tokens must never be logged; their storage follows dedicated hashing and expiration mechanisms.

## Agenda import API

Same-origin integrations can POST JSON to `/api/sessions/from-agenda` with the organizer's MeetLoom session cookie. The request accepts `requestId` (UUID), `title`, `durationMinutes` (1–1,440 whole minutes), an optional `folder` path, an optional `workspaceId`, an optional `startTime`, an optional `date` and `blocks` (1–1,000 ordered entries with a `title`, an optional `facilitator`, an optional plain-text `description` and an optional fixed `durationMinutes` of 1–1,440 whole minutes). The start time uses 24-hour `HH:mm` and sets the first day's start in the agenda timezone. Its explicit value overrides the workspace default. When omitted, the usual workspace or personal default applies. The server reserves the fixed durations and splits the remaining time equally across blocks without a fixed time, giving the first of those blocks one extra second each as needed. Each flexible block needs at least one second. Fully fixed agendas must add up to the total duration. A single transaction creates the session, the folder entry and a visitor link scoped to the agenda's first day. The response contains `sessionId` and `shareToken`, for the editor at `/session/{sessionId}` and the visitor page at `/s/{shareToken}` under the installation's base path, and the first day's actual `date`.

A successful request returns 201. The same request ID and content return the current link address with 200 within the same personal account or workspace. If the linked agenda is in the trash, the same request creates a replacement agenda with a new visitor link and returns 201. The original remains available to restore under the normal retention policy. Reusing the ID with different content or when an agenda outside the trash has an unavailable link returns 409. The visitor link includes the imported titles and public columns and has comments disabled. Organizers can manage it through the standard sharing panel.

The optional calendar date uses `YYYY-MM-DD` and applies when creating an agenda or a replacement after it has been trashed. Omitting it preserves the usual creation date. Like the timer's initial mode, the date is a creation preference excluded from the import fingerprint. A retry with a different date returns the existing agenda with its current first-day date, including manual changes in MeetLoom.

An integration can add `?defaultStartMode=planned` to preselect “From scheduled time” in the timer controls of a newly created agenda. The facilitator still starts the timer. The selection applies when the planned start is available, and the query does not change the identity or settings of an existing import. The server keeps the preference in a separate table and returns it alongside the agenda on authenticated reads. The agenda document retains its format during a rolling update or image rollback.

`GET /api/sessions/from-agenda/workspaces` lists workspace IDs and names where the signed-in organizer is an administrator or editor. Selecting one applies the normal workspace defaults and permissions to the imported agenda. Administrators and editors can recover the mapped visitor link while the agenda remains in that workspace. The response includes `supportsLiveOrder: true` when linked imports are available and `supportsAgendaDate: true` when imports accept a date.

The authenticated lookup GET at `/api/sessions/from-agenda/existing` accepts the import request ID and optional workspace ID. Its response gives the existing session ID, its active share token or null, and the actual date of the first day.

A linked import includes a stable `sourceReviewId` (UUID), a monotonic `sourceRevision` (nonnegative integer) and a unique `sourceItemId` (UUID) on each flexible demonstration block. Keep the same import request ID when only the demonstration order or revision changes. The server stores the mapping separately from the agenda and visitor content.

`PUT /api/sessions/from-agenda/order` takes `sourceReviewId`, `itemIds` (up to 3,000 unique UUIDs in the latest order), and `revision` (the source revision). It reorders imported demonstrations in existing slots across active agendas the caller can edit. Current and completed blocks, fixed slots and manually inserted blocks keep their positions. Unknown IDs are skipped and stale revisions are ignored. The response contains the numbers of matched agendas, updated agendas and agendas that could only partly match the requested order (`matched`, `updated` and `partial`). The usual session updates carry the new order to editors and visitors.

An installation can additionally authorize one [same-site HTTPS organizer origin](docs/deployment.md#agenda-import-from-a-sibling-origin). The workspace listing, import, order update and their preflights use exact origin, route and method checks. The MeetLoom cookie, existing origin protections for other routes and visitor link permissions retain their original scope.

## Trust boundaries

A public projection is explicitly constructed on the server. It excludes team columns, internal comments, versions, and organizational data. Links can restrict permitted content. Participant exports also use a projection before serialization; team exports require explicit action.

Rich text is a validated JSON tree rendered through an allowlist of React components and safe attributes. Import is not attachment storage: content size and processing time are bounded, and unsafe archives and XML are rejected. AI receives the selected context through a configured server endpoint; its output becomes a validated proposal, never an unrestricted privileged mutation.

OIDC and SMTP appear in user workflows only when configured. Tests use local mock adapters; interoperability with an installation's actual services is a separate validation step.

## Retention and operations

Deleted items are recoverable for 72 hours; sessions in the trash for 30 days. Automatic and named versions have separate limits, and cleanup work is bounded. See the [workspace and recovery guide](docs/workspaces-and-lifecycle.md) for exact rules and [operations](docs/operations.md) for backups.

CI runs API contracts against SQLite and PostgreSQL, builds both parts, and checks manifests. The release workflow rebuilds the selected commit, runs a smoke test with an arbitrary UID and read-only root filesystem, scans the image, and then publishes to Docker Hub. Operators update the cluster separately; GitHub has no cluster credentials.

## Detailed contracts

| Topic                                     | Document                                                                            |
| ----------------------------------------- | ----------------------------------------------------------------------------------- |
| Pages, forms, responses and image answers | [Pages and forms](docs/pages-forms-contract.md)                                     |
| Rich text format, tasks and materials     | [Rich text and preparation](docs/rich-text.md)                                      |
| Merging, conflicts and presence           | [Concurrent editing](docs/collaboration.md)                                         |
| Conversations, mentions and notifications | [Discussions and notifications](docs/team-comments.md)                              |
| Facilitator assignment and invitations    | [Facilitators](docs/participants.md)                                                |
| Capacity measurements                     | [Load test](loadtest/README.md), [architecture review](docs/architecture-review.md) |
| Security findings and fixes               | [Security reviews](docs/security-review.md)                                         |
