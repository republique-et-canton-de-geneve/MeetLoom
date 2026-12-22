# Status and known limits

Reviewed on December 22, 2026, for version 1.7.2. Changes by version are in the [changelog](../CHANGELOG.md).

MeetLoom is functional: planning, facilitation, sharing, forms, exports, workspaces and administration are all in place. This page says what is checked automatically, what to check in your own environment, and which limits to expect.

## Checked on every change

- Types, lint, unused code and formatting.
- API and domain tests, on SQLite and on PostgreSQL.
- Browser journeys in Chromium against the production build: accounts, agenda, sharing, timer, administration, data transfer, quick meetings, organizational sign-in with a simulated provider.
- Vulnerabilities of the dependencies, code analysis with CodeQL, and a scan of the container image, which must run without root and with a read-only file system.
- Rendering of the OpenShift and Kubernetes manifests.

What people checked by hand, with dates, is in the [manual test record](manual-qa.md).

## To check in your environment

These depend on your services, browsers and workstations. Automated tests replace them with simulated ones.

| Subject                         | What to check                                                                                             |
| ------------------------------- | --------------------------------------------------------------------------------------------------------- |
| AI                              | The quality of the proposals with your model, and the answers' format. Tests use a local simulated server |
| Organizational sign-in          | The first sign-in of someone who has no MeetLoom account yet, with your provider                          |
| Email                           | Delivery through your relay, including to addresses outside your organization                             |
| Word, PowerPoint and PDF export | The layout in the versions you use. Tests check the content of the files, not how Office displays them    |
| Sound alerts                    | The sound on the computer used to facilitate. Browsers block sound until you click in the page            |
| Always-on-top window            | Its behavior above a full-screen slideshow, which depends on the operating system                         |
| Backups                         | A real restoration, in a separate environment                                                             |

## Known limits

- **Refresh.** Open pages update every three seconds. Several people can edit the same agenda, but not the same field at the same time: MeetLoom then reports a conflict, and you can export your version before loading the other one.
- **No block or session library.** Duplicate a session, or set a workspace's defaults, to reuse a structure.
- **No attachments on blocks.** Imported documents are read, not kept. Images are accepted in form answers.
- **Always-on-top window.** Only Chrome and Edge on a computer keep it above other applications. Elsewhere, it is an ordinary window.
- **Accessibility.** The code follows automated accessibility rules, but no full audit was carried out.
- **SQLite serves one instance only.** Several pods need PostgreSQL.
- **Request limits are counted by each instance,** and people behind one public address share them. See [rate limits](operations.md#rate-limits-and-proxy-configuration), in particular if many people in one room send visitor comments at the same time.

## Size limits

| Item                           | Limit                                                                        |
| ------------------------------ | ---------------------------------------------------------------------------- |
| Session                        | 30 days, 1,000 blocks, 1,000,000 characters in all                           |
| Block                          | 24 hours, 30,000 characters per field, 20 assigned people                    |
| Groups and parallel activities | 5 levels, 12 rooms per parallel activity                                     |
| Columns, categories, tags      | 20 columns, 30 custom categories, 20 tags per session                        |
| Pages                          | 30 per session, 100 sections each                                            |
| Forms                          | 30 per session, 100 questions each, 30 choices or rows per question          |
| Responses to a published form  | 5,000, and 100 MiB of answers and images                                     |
| Comments on a visitor link     | 2,000                                                                        |
| Versions                       | 100 automatic and 100 named per session, and the last 1,000 activity entries |
| Trash                          | 30 days for a session, 72 hours for an item deleted inside a session         |
| Imported document              | 5 MB. A quick meeting invitation: 10 MB, read in the browser                 |
| AI conversation                | 60 messages, 60,000 characters of context                                    |
| Backup or export file          | 100 MB once decompressed, adjustable with `DATA_ARCHIVE_MAX_MB`              |
