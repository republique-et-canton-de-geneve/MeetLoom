# Manual acceptance testing

Dated records of what was checked by hand, in a browser or with real files, most recent first; the first checks of September 2026 are grouped by subject further down. Interface labels are quoted in the language used for the test. A record describes the version of that day: for the current state and what is left to check, see [status and known limits](status.md).

## Dependency updates — December 22, 2026

Agent-run checks, not user acceptance, on `main` with helmet 9.0.0 and 12 other production updates:

- The server was started with helmet 8.3.0, then with 9.0.0. A page, an API answer and an API error carried the same headers both times.
- The 125 icons used by the interface are drawn the same by lucide-react 1.91.0 and 1.94.0.
- A Word export with every kind of text formatting, links, colors and lists has the same content with docx 9.16.2 and 9.18.0. It was compared part by part, not opened in Word.
- The 40 browser journeys pass in Chromium on the production build.

## Durations, links and form answers — December 22, 2026

In headless Chromium, on the production build with SQLite and fictional data, before and after the fixes:

- **Durations of 90 to 1,440 minutes.** Before, the field was 16 px wide in the agenda and 4 px when durations had their own column. Now every digit shows in both layouts, on a phone-sized window, in the overview, the details panel, the overview of parallel rooms and the side-by-side view. On hover, − and + stay inside the cell and leave the drag handle free.
- **Link form.** Before, clicking **Apply**, or reaching it with Tab and pressing Enter, closed the editor without the link. Now the link is saved in both cases, as with Enter in the address field. A text color was applied and saved, Shift+Tab reached the toolbar with the editor still open, and clicking elsewhere still closed it.
- **Form answers.** The API test sends 300 answers from one address. Before, 270 were refused with HTTP 429. This was not tried with a real room.

Safari and Firefox were not available for these checks.

## Live order for linked agenda imports — December 15, 2026

On a local Chromium setup with both applications and synthetic data, an organizer sorted eight demonstrations while the introduction was running. An already-open MeetLoom editor and an anonymous visitor page received the new order. The agenda and link IDs, block IDs, timings and running introduction stayed intact. Moving a demonstration manually also synchronized. Replaying the revised import kept the same agenda and link. When a second tab reordered demonstrations while creation was delayed, the new agenda caught up to the latest order after creation.

The API regressions exercise concurrent revisions, preserved timer history and manual slots, workspace editor access, viewer and outsider isolation, closed and trashed agendas, exact origin checks and order commands containing up to 3,000 source IDs. The agenda and snapshot suites passed on SQLite and disposable PostgreSQL.

## Automatic organizational sign-in — December 9, 2026

All 37 Chromium journeys passed, including the six SSO cases with a simulated provider. The form stays unmounted during automatic sign-in, failure and logout do not retry, and the native and proxy URLs restore private deep links. The service tests check concurrent first sign-ins that create one account and overlapping flows in the same browser. A real existing account also signed in automatically against a development identity provider. Check first-time account creation against the provider before enabling it on an installation. The local test image reused its existing runtime with a read-only root and an arbitrary UID. The build used cached Vite 8.3.8 because the registry request for the locked 8.4.1 timed out.

## Timer default for agenda imports — December 8, 2026

On a local same-origin setup with synthetic data, Chrome opened new personal and workspace imports with **Depuis l’heure prévue** selected and the timer idle. Saving edits and reopening kept the default. Clicking **Animer la séance** sent the planned start mode. A manually created agenda opened with **Commencer maintenant**, and retrying a legacy import kept its original agenda and visitor link. The agenda API tests passed on SQLite and a disposable PostgreSQL database.

The compatibility regression inspects the stored agenda before and after an edit and timer update. The preference stays out of the agenda document and comes back on an authenticated read. The snapshot includes it separately, and visitor links and manual duplicates omit it.

## Upgrade compatibility for agenda imports — December 2, 2026

In an isolated PostgreSQL 16 database, one 1.3.0 instance and two upgraded instances ran side by side under an arbitrary UID with read-only container roots. Both versions opened the existing session and its visitor link. The two upgraded instances agreed on the result of an import and its retry. All three instances read the newly imported agenda and its live timer. Restarting 1.3.0 alone against the same database preserved both sessions and their visitor links. This check used a synthetic subpath proxy configuration.

## Start times on imported agendas — December 2, 2026

The import exposes 14:37 in the organizer session and its visitor link and accepts both 00:00 and 23:59. The API rejects noncanonical and out-of-range times. A workspace with a 10:30 default uses 15:45 for an agenda with an explicit start and keeps 10:30 for an agenda whose request omits the time. Eleven agenda tests passed on SQLite and twelve targeted tests passed on PostgreSQL, including the existing multi-instance check.

## Fixed durations on imported blocks — December 2, 2026

The 60-minute import reserves five minutes each for the first and last blocks, leaving 50 minutes for 14 demos. Four demos get 3 min 35 s and ten get 3 min 34 s. The 120-minute fixture preserves a 10-minute opening and a 15-minute closing. Tests check order, the shared timer's total, unchanged retry links, fully fixed agendas, time bounds, and compatibility with older import requests. Ten agenda tests passed on SQLite and eleven targeted tests passed on PostgreSQL, including the existing multi-instance check.

## Optional agenda workspaces — December 2, 2026

The cross-origin browser test verified that two editors recover the same workspace agenda and visitor link. The first editor moved it to the trash and the second created its replacement. The selected workspace's folder and audience description were present. The test also exercised a personal import, a viewer and an outsider. The API regression verifies inherited defaults, editable-workspace selection, CORS scope and denial of link recovery after an agenda moves out of its workspace.

## Agenda folders and recreation — December 2, 2026

Regression tests first reproduced the 404 after reimporting a trashed agenda and the rejection of the new personal folder and description fields. With the fix, the same payload and account create one replacement under concurrent retries, with the original still restorable. A revoked link remains unavailable while its agenda is outside the trash. Two users can import the same review into their own folders and obtain distinct sessions and links. The PostgreSQL run passed 21 targeted tests, including concurrent requests to two application instances.

In a two-origin Chrome test with a persistent SQLite fixture, the agenda and its personal folder survived an application restart. The public description contained the supplied audience text and omitted private review notes. The original remained in the trash when the same request generated its replacement.

## Agenda import — December 2, 2026

The new API test reproduced the missing route before implementation. It now verifies that 14 ordered topics fit exactly into 60 minutes, with two blocks of 4 min 18 s and twelve of 4 min 17 s. It also verifies presenter names, a live visitor link, consistent responses to concurrent retries, separate ownership, link renewal and revocation, and rejection of unauthorized or invalid input. The agenda import and snapshot tests passed under Node 24.22.3 on SQLite and disposable PostgreSQL. The full SQLite check passed with 478 tests successful and two skipped, both TypeScript checks and the production build. PostgreSQL passed 479 tests with one skipped.

All 31 existing Chromium journeys passed. In a separate local browser check, an agenda created through the real API displayed seconds in the editor and visitor agenda. A separate visitor browser context opened Document Picture-in-Picture and followed the current block after the organizer advanced the timer. The fallback separate window was also exercised. Physical Windows window priority and capture of the floating window during a real call remain to be verified in the meeting setup.

A local reverse proxy also served the real review Hub and MeetLoom together. Chromium reached the sign-in prompt, retried with the scoped MeetLoom cookie, created the agenda with the assigned presenter, and opened the live timer from a separate visitor context.

## Mail entry points — November 18, 2026

The native invitation assertion first reproduced the regression: enabling `APP_PUBLIC_URL` made an account invitation created at the native URL point to the alternate Host. Synthetic SMTP tests now cover account, session and workspace invitations for new and existing accounts, password recovery, report notifications and their durable retry. Each runs with native, alternate and unrecognized Hosts; forged forwarded Host/prefix headers never become email URLs. A scheduled-mail regression keeps reminder and digest links on `APP_ORIGIN` while the alternate URL is configured. These tests use local fixtures and do not send real email or validate an external proxy.

Linux Node 24.21.0 passed all 22 public-URL/service tests, lint (zero errors, existing 76-warning budget), deadcode, type checking, the production build and formatting. The full SQLite/API suite has 475 tests: 474 pass and the PostgreSQL-only multi-instance case is skipped without a database. Chrome on Windows against that production build served by Linux Node 24 passed five account and alternate-URL journeys, including worker loading, editing and visitor sharing. No persistence format changed; the normal CI PostgreSQL and full browser jobs provide the broader integration checks.

## Graceful shutdown preparation — November 18, 2026

A regression test starts the actual application entry point under Node 24 with a disposable SQLite database and a loopback-only AI provider. It creates a synthetic account through the normal setup endpoint, calls the existing authenticated AI generation route and signals SIGTERM once that provider has received the request. The provider answers after 11.5 seconds. Before the correction the test failed with `UND_ERR_SOCKET` when the previous ten-second deadline closed the response. After the correction the application refuses a new TCP connection during the drain, returns the complete expected HTTP 200 block and exits with code zero. A second contract test checks the supported AI limit against HTTP drain, Kubernetes/Compose grace and both installer rollout budgets. These tests invoke no real AI, SMTP, identity provider or deployment.

Fresh isolated Linux Node 24.21.0 verification passed lint (zero errors, unchanged 76-warning budget), deadcode, both TypeScript projects, the production build, repository/infrastructure formatting and Bash syntax. The full SQLite/API suite has 472 tests: 471 pass, including the two shutdown regressions, and the PostgreSQL-only multi-instance case is skipped without a database. No persistence schema or user journey changed, so the existing PostgreSQL and browser suites are left to the normal PR checks rather than reported as freshly run here. PowerShell installer parsing also passed.

The deployment guide records the bounded 660-second drain, 690-second container grace and 1,800-second two-pod rollout wait. These are maximum budgets, not fixed waits. The first transition from an older image still uses that old pod's shutdown behavior and immutable lifecycle settings. Real router propagation, integrations and already-open browser assets need operator validation before declaring an uninterrupted rollout.

## Dual URL preparation — November 18, 2026

Optional `APP_PUBLIC_URL` selects a second trusted Host and external path behind a prefix-stripping proxy. Browser assets, worker loading, routes, copied links, API calls, session/OIDC cookies, CSRF, MCP and mail links use that explicit configuration. Native root authentication and database formats remain compatible with release 1.2.0. No schema changes.

Local verification used Node 24 containers for SQLite and PostgreSQL 16. All 470 PostgreSQL tests passed, including multi-instance initialization. SQLite passed 469 tests with the PostgreSQL-only test skipped. Type checks and production build passed. Lint retained zero errors and the existing 76-warning budget, deadcode passed, and formatting passed. All 31 Chromium journeys passed on the Windows test host, including the second-host proxy, bare prefix, deep-link refresh, module worker, session creation and visitor sharing across both addresses. OIDC and SMTP used mock providers only.

The URL checks were repeated with dependency updates from main `51c190f`. Node 24 check and all 470 PostgreSQL tests passed again, along with lint, deadcode and formatting. Installer syntax was checked with the PowerShell parser and Bash.

The browser suite includes the proxy's startup readiness and explicit `/index.html` base injection. Remaining operator checks are the real proxy Host/path contract, provider callback registration when enabled, mixed-version asset handling and a rollout that keeps ready capacity throughout.

## PR #72 review regressions — November 4, 2026

Agent verification, not additional user acceptance. Reviewed every Codex thread, including comments posted against older commits; replies identify the fixing commits and regression evidence. The earlier document-input, fallback-window, detached-occurrence and browser-timezone fixes were independently rechecked before resolving those threads. CodeQL had already resolved its worker-origin thread after the protocol guard.

- The new agenda-row regression failed before correction: the drop overlay appeared, but the row stopped propagation without an internal block being dragged, so no quick countdown started. Agenda, group, overview and navigation handlers now consume only their own internal drags. The existing import journey was extended, rather than adding another scenario: it preserves six input/label events, completes a real two-block document import, reorders blocks by dragging, then starts and closes temporary countdowns from eight editor targets. Saved sessions remain unchanged and no AI or mutation request is sent.
- The new cross-timezone ICS regression failed before correction: a November 3, 20:30 Los Angeles exception belonged to November 4 in its UTC series, but the reader chose the following week. Exception candidates now use resolved instants and dates in the series timezone for filtering, ordering and ambiguity checks. Tests cover Los Angeles/Tokyo/UTC equivalence, a non-UTC series, moved dates, ordering, ambiguity and DST rejection.
- Independent adversarial review caught a regression while making that change: resolving tomorrow's occurrence before stopping could reject a valid day ahead of a DST transition. A failing test reproduced both March and October transitions. The expansion now stops before resolving that irrelevant next day, while still checking other occurrences on the selected day. All 22 parser tests pass, including independent reproductions of those two transitions.
- The next Codex review identified the equivalent issue for explicit exceptions outside the selected day. Three new parameterized tests were red before correction. Ambiguous instants and gap-offset hypotheses now retain their possible days in the series timezone; errors are deferred until they could affect the earliest selected day. The tests cover past/future exceptions, a next invalid occurrence preceding a later valid one, and both sides of series-local midnight between Zurich and Cape Verde. All 25 parser tests and eight additional independent reproductions pass. No ambiguous instant is accepted arbitrarily; MSG keeps the same strict resolution helper.
- Another Codex finding reproduced an unrelated future all-day MSG exception blocking a valid timed meeting. A source-wide review confirmed the equivalent ICS problem, including cancelled exceptions. Both readers now defer all-day rejection to the relevant occurrence. Four new tests cover before/after/selected/next occurrences, cancellation, Tokyo-local moved dates and strict DATE/recurrence-ID/mixed-type validation (including February 30). The 29 parser tests pass. The synthetic ICS follows [Microsoft's documented Outlook exception export](https://learn.microsoft.com/en-us/openspecs/exchange_standards/ms-stanoical/1c70d4c6-ba39-4965-8090-3020358bae34): an instance can become all-day independently of its timed series. Master/detached all-day invitations remain rejected.
- Manual Gstack Browse on a disposable local SQLite instance checked the French/English welcome page at 390px and a synthetic calendar drop onto an existing agenda row. The quick panel showed a scheduled 45-minute meeting with 35 minutes remaining and the expected end, above the unchanged five-minute saved block. Screenshots were inspected. No real provider or private invitation was used. This scripted browser drop is not a new native Outlook/PowerPoint or automatic-PiP acceptance test.
- Local `npm run check` passes: 466 tests, 465 passes and one PostgreSQL-only skip, both TypeScript projects and the production build. All 30 Chromium E2E journeys pass, including the eight-target drop journey and independent fallback windows. Lint has zero errors and the unchanged 76/76 warning budget; deadcode and formatting pass. Hosted PostgreSQL and security evidence must be checked on the current [PR head](https://github.com/republique-et-canton-de-geneve/MeetLoom/pull/72/checks).

## Anonymous quick meetings and native-drop delay — November 4, 2026

- User feedback confirmed that native Outlook dragging works. Recording analysis found the drag overlay visible at 2.2 s, likely release at 2.85 s, loading at 26.75 s, countdown at 26.90 s and PiP at 27.00 s. Mouse release is inferred from the cursor, not instrumented. The long wait is before the web drop handler can run, not evidence of slow AI or agenda generation.
- Primary Chromium source confirms temporary-file preparation and optional delegate checks before delivery of native virtual files. Independent Chromium measurements with the supplied local file: picker-to-countdown 395/265/276 ms, byte reading 15.3/11.7/11.4 ms, worker 198.9/180/174.4 ms. These are workstation measurements, not a universal latency guarantee. Private recordings, extracted frames and profiling scripts remain ignored.
- In a fresh unsigned browser on the local production build, opened **Séance rapide**, selected the supplied `.msg`, observed the correct scheduled countdown and a real PiP. Verified `auth/status.user === null`, no cookie, French/English labels, the sign-in requirement for AI, and the mobile panel without horizontal overflow. No real provider was called. The ignored upload copy was deleted.
- New E2E was red before the anonymous welcome-page integration. After integration all 28 journeys passed. The guest case also checks initial installation, no cookies, only existing public read endpoints, no session/import/AI writes, reload disposal, and disabled analysis even when the status advertises a configured provider. Subsequent focused checks cover the mobile welcome controls. Unit/API suite: 450 tests, 449 pass and one PostgreSQL-only skip.
- PR review follow-ups were reproduced before correction: document-import input/label drops were incorrectly canceled; a quick fallback timer reused the saved session's popup (two pages instead of three); and a lone detached ICS occurrence was rejected. The fixes retain existing file-input ownership, use distinct fallback popup targets and accept explicit detached-occurrence schedules. The parser's 17 tests preserve cancellation/all-day/timezone/range safeguards. Combined `npm run check` passes with 453 tests (452 pass, one PostgreSQL-only skip), both TypeScript projects and production build. All 30 E2E journeys pass, including real document import and two real, independently controlled fallback windows; lint (76/76), deadcode and formatting pass.
- A further review found the quick model inherited Europe/Zurich while its schedule used the browser's zone. A new UTC/Tokyo domain test failed before the fix. The temporary model now uses the browser's timezone before constructing its day, preserving absolute invitation instants and making the schedule/expected end consistent. The combined suite now totals 454 tests (453 local passes, one PostgreSQL-only skip); browser coverage also checks the public countdown in UTC.

## Quick meetings — November 4, 2026

Agent verification on a disposable local SQLite instance, using Gstack Browse and the production build. This is not user acceptance.

- Read the supplied Outlook `.msg` through the picker in the actual browser worker. The recurring series resolved to November 4, 14:00–14:45 Europe/Zurich, a 45-minute block and a countdown to the planned start. Subject/body/recipients were not committed as fixtures; the ignored upload copy was removed afterward.
- A real Document Picture-in-Picture window opened and rendered the same changing countdown and scheduled end. Checked English translation in both windows and a 390 × 844 viewport: the quick panel stayed inside the viewport without horizontal overflow. Inspected both screenshots and found no browser-console errors. Screenshots contain private invitation context and remain ignored locally.
- Confirmed zero saved sessions before/after, no invitation text in browser storage, and no quick panel or PiP after reload. The normal dashboard remained available. The local AI provider was disabled; no real invitation text was sent to a model.
- Automated checks: 450 tests (449 pass, one PostgreSQL-only skip), both TypeScript projects and build; lint 0 errors with the unchanged 76-warning budget; deadcode and formatting pass. Fourteen new parser tests cover synthetic MSG/ICS, timezone/DST, recurrence exceptions, cancellations and limits; five domain tests cover scheduled countdown/catch-up and explicit AI prompting.
- All 27 maintained E2E journeys pass with local Chromium through `PW_CHROMIUM_PATH`. Two new journeys cover drop/picker, elapsed timing, PiP rendering/refusal, French/English, explicit AI request/preview/application and no persistence across reload. Their AI response and PiP capability are simulated; parsing, timer transitions and network assertions are real.
- Native Outlook-to-Chrome drag transfer and PowerPoint slideshow behavior still require the user's workstation check. Browser refusal of automatic opening has an explicit one-click fallback. Local audit endpoints were unavailable; GitHub's dependency audit and container/Trivy checks passed on `ee31ce9` after registry normalization. A public-registry invariant now prevents that installation regression.
- A separate Chromium experiment confirmed dedicated-worker message origins are empty. The worker now enforces that protocol and validates its payload before decoding; the 14 parser tests include invalid payloads. After this guard, the account and quick-meeting E2E subset passed again (6/6). CodeQL findings and current-head checks are tracked on [PR #72](https://github.com/republique-et-canton-de-geneve/MeetLoom/pull/72).

## October 26, 2026: dependency compatibility verification

Agent-run automated checks, not user acceptance: on the repaired runtime dependency group (PR #55), `PW_CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e` passes all 25 nominal journeys against the production build and disposable SQLite database. The existing encrypted-transfer journey (`e2e/06-data.spec.ts`) downloads a dated `meetloom-*.mldx` file, imports it, signs everyone out and signs in again. That journey failed on the original PR head because Express 5.3 returned an unquoted Content-Disposition filename; the frontend now accepts both supported forms. The full suite also covers French/English, private visitor projections, editing, timers and administration. The subsequent Vite 8.3.5 integration also passes a frozen install, local types/tests/build/format checks and all 25 hosted Chromium journeys (CI `40381858747`). No real deployment, provider integration or new user acceptance was performed.

## Initial manual checks

Executed in Chrome on September 23, 2026, using fictional data in the local test database on port 3001. The first-installation database on port 3000 is separate. These checks are not the maintained end-to-end suite, which is scheduled after user acceptance. French labels below identify the exact UI and test data used.

## Agenda editing and content

- Signed in, opened an agenda, changed its title and duration, saved, and reloaded it.
- Pressed Enter in a block title: a new block was created and its title selected. Entered “Synthèse au clavier”; entering `1h15` produced a 75-minute duration and recalculated subsequent times.
- Saved bold rich text and found it again after reloading. Fixed a first-click focus issue in Pages, then verified typing on the first click, changing the section to H2, and viewing that heading through a visitor link.
- Created a group with 25-minute and 10-minute activities. Both agenda and Overview showed 35 minutes. Enter in a child title created and selected the next child; adding “Restitution finale” increased the group to 45 minutes.
- Displayed description and duration as separate columns, then moved Notes before Facilitator. Headers and fields followed the new order.
- Resized the block inspector with the keyboard and assigned Camille Martin. Corrected an ambiguous checkbox label found during the test.
- Pinned the editable Page “Brief latéral” beside eight agenda blocks, then closed its side panel.
- Anchored an imported second block at 09:15 after a five-minute first block. The first block moved to 09:10, also shown in Overview. Switching display time zone to America/New_York and 12-hour format showed 03:10 AM and 03:15 AM without changing reference times.

## Sharing, Pages, and forms

- Created “Brief de l’atelier”, entered content, and set its audience to public. The visitor link displayed the Page; internal notes were absent.
- Published “Retour sur l’atelier” with a required 1–5 scale and “Always anonymous” responses. Empty submission was rejected; response 4 was accepted. The organizer saw one anonymous response with the correct question, value, and published version v1.
- Posted a visitor question under a visitor name and found the conversation within that link's scope. Disabling the link cleared previously displayed visitor content on automatic refresh.
- Fixed PATCH defaults that overwrote omitted sharing options, with API regression coverage. After rebuilding, reactivated the link with comments, the published form, and a Page as its initial destination. The visitor landed on the Page, retained the previous conversation, and successfully submitted response 5 through the embedded form.
- Created and published “Retour image – recette” with a required image question and anonymous responses. Uploaded a real PNG through Chrome's file chooser. Fixed image decoding to use `createImageBitmap` without weakening the content security policy. The preview appeared and submission succeeded. In the organizer's Responses tab, the authenticated image opened with a decoded width of 256 pixels and a completed load. API tests cover access denial to unauthorized readers; this was not repeated manually with another account.

## Imports, exports, and versions

- Imported two text rows, edited their preview to 5 and 15 minutes, and added a day without replacing the first one.
- After enabling file URL access for the Chrome extension, uploaded `qa-agenda.csv`, read its four columns, checked two activities with 5/75-minute durations, and added them to the agenda. Text/CSV imports no longer create duplicate empty native columns.
- Downloaded Word and PowerPoint files through the UI. Inspected their OOXML archives: expected content was present and private sentinel notes were absent from participant exports. Checked the integrated preview and saved the “Comité A4” preset. **Visual opening in Microsoft Office was not performed.**
- Excluded the first 15-minute activity from export and confirmed that the next activity retained its original 09:15 start in the preview.
- Triggered “Copy table” and received its success confirmation. HTML/TSV output has automated coverage. Pasting into native Excel was not verified because the browser tool's virtual clipboard is separate from the clipboard used by the page.
- Created “Recette avant modification”, viewed its day preview, and restored it by copying into a new day. The activity log showed the expected author, version, day, and added blocks.

## Organization, collaboration, and navigation

- Created workspace “Équipe recette”. Empty nested folders `Ateliers/Septembre` survived reload and workspace reselection. Opened the September subfolder, created a session, and confirmed that both the creation dialog and saved editor contained `Ateliers/Septembre`.
- Extracted a day into “Atelier extrait – recette” from Multi Plan. Changed its first block title in the secondary panel, opened a Page in the source session, returned to Multi Plan, and confirmed that the secondary title had been saved.
- Tried dragging a block across the two agendas through the browser automation drag command. The block did not move, so **native drag-and-drop is not recorded as manually verified**. The command-based transfer path and server contracts are assessed separately.
- Selected “Discussion” with the keyboard in Multi Plan and used Copy blocks. The UI confirmed the transfer; the original remained in the source and a second 12-minute block appeared in the destination. The confirmation explicitly stated that imported internal fields remain private.
- Opened “Revue équipe” in two tabs. Left a 10-minute duration field focused in the first tab, changed it to 15 in the second, then blurred and reloaded the first. It retained 15. Presence showed the second window.
- Changed “Discussion” to 12 minutes without submitting or blurring the field, used browser Back to return to the dashboard, and reopened the session. The 12-minute value was preserved by the navigation save guard.
- Posted a private comment, replied, resolved the thread, and found both messages using the Resolved filter.
- Closed the extracted session: its title became read-only and facilitation controls disappeared. The report showed one session and 3 h 32 planned. Moved it to trash, restored it within the 30-day window, and confirmed that it remained closed. Reopening restored editing and facilitation.

## Facilitation and responsive UI

- Started and paused the shared timer and observed the synchronized public view. Activated Document Picture-in-Picture without an error. **Keeping it above a real native PowerPoint slideshow remains unverified.**
- Set an advance reminder at 20% remaining, selected the soft sound, triggered its preview without an error, and saved preferences. Tool output does not establish that the physical speakers were audible.
- Started a 15-minute block, extended it to 16 minutes, paused, advanced, and finished. Applied actual durations, then restored the original 15/10-minute plan. Fractional duration display was limited to two decimal places without changing persisted values when an unedited field loses focus.
- Created a six-second block followed by a ten-minute activity. Enabled automatic advance after the first deadline, observed the next activity, and used “+1 min to previous”. The first duration became 1.1 minutes and the live timer returned to that extended block. Reset the timer afterward.
- Tested the English editor at a 390 × 844 viewport: the page remained within the viewport while the agenda grid had its own horizontal scroll. Switched to French and checked that the Columns panel was readable at that width. Removed the viewport override afterward.
- Restarted both local previews with the final build and without the mock AI provider. Checked the first-account screen on port 3000 in French, switched to English, and returned to French. No account or sample password is preinstalled in this first-installation database.

## Continuation smoke test (Claude Code, headless Chromium)

Executed on September 23, 2026 against a production build (`npm run build`, `node dist/server/index.js`) using a new SQLite database in a scratch directory and a fictional account. This is a smoke test of the continuation's changes, not a repetition of the scenarios above.

- Created the first account in French, reached the dashboard, and opened the “Une nouvelle séance” dialog. No page or console errors were reported.
- Found the workspace selector and “Créer un espace” flush against the sidebar's left edge (x = 0) while the workspace card was indented by 18 px. After the CSS correction, the selector and card both start at x = 18 at 1280 and 1000 px, at x = 10 at 800 px, and the mobile layout at 400 px is unchanged; no viewport produced horizontal page scrolling. Checked in French and English.
- Stored English as the interface language and reloaded: the UI was English but `<html lang>` remained `fr`. After the correction, the same reload reports `lang="en"`.
- The dashboard caption “ESPACE DE TRAVAIL” appears twice in the sidebar. This wording question is left for the user's acceptance review.

## Acceptance round 1 fixes (Claude Code, headless Chromium)

Executed on September 24, 2026 against a production build with a new SQLite database in a scratch directory and fictional data, after the user's first acceptance findings. The reference video supplied by the user was reviewed frame by frame: after “Next” at about 15 s, then about 13 s on block 2, returning to block 1 resumed it at −0:46 and block 2 showed as not started.

- Created “Test séance” with two one-minute blocks (“bloc 1”, “bloc 2”) and started it with “Commencer maintenant”. After about 6 s the timer showed 00:55. “Bloc suivant” showed bloc 2 with 00:59. Changing bloc 1's duration to 2 in the agenda, then “Bloc précédent”, showed bloc 1 with **01:53 remaining** (2 min minus the time already spent) instead of 02:00. No page errors were reported.
- The time display row reads on one line at 1600 px: “Affichage des horaires”, the timezone select and the “12 h” checkbox. At 390 px it wraps without horizontal page scrolling.
- With no block, the start options read “Commencer maintenant” and “Depuis l’heure prévue (ajoutez d’abord un bloc)”, disabled; English shows “From scheduled time (add a block first)”. The explanation for a start time still ahead (“disponible dès 09:00”) is covered by unit tests, because the browser clock could not be moved before the scheduled time.
- The dashboard sidebar shows a single “ESPACE DE TRAVAIL” caption, no longer shows the “Un espace qui vous appartient” card, and lists the folders above the account footer.

## Acceptance round 2 fixes (Claude Code, headless Chromium)

Executed on September 24, 2026 against a production build with the scratch database from round 1.

- Sign-in shows “Pas encore de compte ? Les comptes sont créés sur invitation…” under the form.
- The start menu and “Animer la séance” are 10 px apart. Both start options are enabled; when the start time is still ahead, the option reads “(décompte jusqu’à HH:MM)” (unit-tested, since the browser clock could not be moved).
- Inserted a group between “bloc 1” and “bloc 2” with the “+” in the gap (menu: Bloc, Groupe, Note, Activités en parallèle). The group is framed around its activities. Added “Sous-activité” inline, moved “bloc 1” into the group and then moved a child back out with dispatched HTML5 drag events; the result survived a reload. Physical mouse dragging was not reproduced by the automation.
- The padlock beside a start time locks it (the time turns green) and unlocks it again.
- Opening details for one block and then another updates the “Bloc affiché” banner (“Nouveau groupe”, then “bloc 2”) and outlines exactly one row.
- During a run, the controls read “+1” and “+5”. After “Bloc suivant” a few seconds in, the passed block shows “< 1 min” in amber with the tooltip “Durée réelle : 0 min 3 s · prévue : 2 min · cliquer pour modifier la durée prévue”; clicking it focuses the planned duration field.
- The timer content rendered in a separate document with the `floating-window` class: at 520×260 everything is visible (clock 83 px); at 360×180 the kicker, position and delta are hidden (clock 58 px); at 220×90 only the clock remains (31 px). No size scrolled. The real Document Picture-in-Picture window was not resized by the automation.

## Acceptance round 3 fixes (Claude Code, headless Chromium)

Executed on September 24, 2026 against a production build with the same scratch database.

- Changing the day's start time to 13:30 moved the first row to 13:30, shown with the fixed padlock; typing 14:00 in the first row changed the day's start time to 14:00.
- A block inside “Nouveau groupe” renders as a full agenda row, identical to rows outside the group, followed by “Ajouter une activité au groupe · ou glissez un bloc ici”. Dragging that child over the last row shows a 3 px green line above it; dropping moves it out of the group (dispatched DragEvents; physical mouse dragging not reproduced).
- Clicking the insert line away from its “+” opens the insert menu.
- After locking then unlocking a time, moving the pointer away hides the open padlock.
- The timer content rendered as the floating window: at 560×188 kicker, title (22 px), position, clock (45 px), label, delta and progress bar are all visible; at 560×130 position and delta disappear; at 420×100 the kicker and label too; at 360×70 and 200×60 only the clock (18 px) and the progress bar remain.

## Acceptance round 4 fixes (Claude Code, headless Chromium)

Executed on September 24, 2026 against a production build with the same scratch database.

- Added parallel activities from the agenda footer: the block shows a compact orange header (time, “(10 min)”, title) with tabs “Vue d’ensemble”, “Salle 1 (… min)”, “Salle 2 (… min)” and “Ajouter une salle”. Added an activity to a room from its tab, added a third room from the tab bar, and renamed it in place. The header has no description, category, assignee or duration field.
- The group header is light blue with the time, “(0 min)” computed from its activities, the title and “Ajouter une activité au groupe”.
- Locking a block one minute before the previous block ends shows “1 min de chevauchement entre bloc 1 et bloc 2”; locking it at its own time, then unlocking it, shows no banner.
- Started “Depuis l’heure prévue” with the day at 23:30: the timer bar turned blue with “DÉBUT DANS” in amber and the countdown before the start.

## Acceptance round 5 fixes (Claude Code, headless Chromium)

Executed on September 24, 2026 against a production build with the same scratch database.

- In “Mon compte & équipe” → “Paramètres de l’installation”, enabled account creation for `example.test` and saved; the services list read “SMTP · non configuré”, “OIDC · non configuré”, “IA · non configuré”.
- From the sign-in page, “Créer un compte” showed “Créez votre compte avec une adresse @example.test.”; an `@autre.test` address was refused with the domain message, then `nouvelle@example.test` created the account and opened the dashboard (“Bonjour Nouvelle”). Sign-up was disabled again afterwards.
- Clicking the parallel block in the minimap scrolled its header into view and focused its title.
- A visitor link on a running session shows the always-on-top button beside the live timer; clicking it raised no error.

## Exploratory QA before the large acceptance test (gstack `/qa`, September 25, 2026)

Run by Claude Code on the production build (`NODE_ENV=production`, PostgreSQL 16, mock OpenAI-compatible LLM) in headless Chromium at 1440 px and 390 px, French and English, with fictional accounts (an administrator and a member) and a session "Atelier QA" with two days, groups, parallel rooms, a note, a Page and a published form. Every fix below has a test that fails without it, except the two layout ones, verified on screenshots.

- **Verified working:** first-installation key (wrong key refused), sign-up, duplicate account, wrong password (the same message for a disabled account, so no enumeration), FR/EN switch with no untranslated interface text, every editor panel, form building and publishing, visitor link with comments and without private notes, anonymous form submission from the link (required question enforced, confirmation, anonymous identity), timer start, +1/+5, next through parallel rooms to the end with the projected end moving by the expected minutes, the visitor following on a phone, account administration (disable signs out and refuses sign-in, re-enable, recovery link, self-demotion blocked in the UI and by the server), closing and reopening a session (read-only banner), trash and restore, version history day restore, the AI panel's error message when the model returns an invalid proposal. No browser console error apart from the one fixed below.
- **Fixed, timer on the device clock (medium):** countdowns compared server timestamps with each device's own clock; a visitor whose clock was ten minutes fast saw five minutes of overtime on a block that had just started. Responses now carry `X-Server-Time` and browsers correct their clock (`src/clock.ts`). E2E: a visitor with a skewed clock.
- **Fixed, finished session (low):** the timer bar kept "1 / 6", "restantes" and "Dans le temps prévu" after the last block, even when the session ended an hour early. E2E.
- **Fixed, date in UTC (low):** a session created between midnight and 02:00 in Geneva started on the previous day; the share dialog's expiry had the same shift. Unit test.
- **Fixed, mobile editor (medium):** at 390 px the days/pages/forms strip widened the page by 28 px and a dashboard rule hid every day's name. E2E at 390 px.
- **Fixed, keyboard (medium):** Escape did not close the "Autres actions" menu, nor the side panels until they were clicked. E2E.
- **Fixed, checkbox labels (cosmetic):** checkboxes rendered centered above their label in the form editor, share dialog and AI panel.
- **Fixed, presence after trash (low):** the closing editor tab got a 404 when leaving a trashed session. API test.
- **Fixed, visitor notes (cosmetic):** notes showed "0 min" on visitor links.
- **Seen, not changed:** in the editor a note still shows a 0 min field and a category (cosmetic); the invitation section tells an administrator that only the administrator can invite (wording). Not tested here: real LLM, OIDC, SMTP, Office rendering, audible alerts, the floating window above PowerPoint, native drag and drop.

## Number fields can be cleared (gstack `/investigate`, October 6, 2026)

Reported by the user with a screen recording: in "Le bon rythme, à votre façon", changing "Minutes avant la fin" from 1 to 2 required typing 2 after the 1, then deleting the 1. Replayed by Claude Code in headless Chromium (fr-CH) against a production build and a scratch SQLite database, keyboard only, as in the recording.

- **Before the fix:** cursor after "1", Backspace: the field still read "1"; typing "2" gave "12", which was saved (still "12" after reload). Typing "0.5" was impossible: the "0" was refused and the field went back to its previous value. In "Mon compte & équipe" → "Sauvegardes et données", "Sauvegardes gardées" behaved the same ("1", Backspace, "9" gave "19").
- **After the fix:** Backspace left "Minutes avant la fin" empty, typing "2" gave "2", saved ("Tout est enregistré") and still "2" after reload. Emptying the field and pressing Tab showed "2" again. Select all, then "0.5" typed one key at a time gave "0.5". "Sauvegardes gardées": emptied, then "9" gave "9".
- Not replayed in a browser: a form scale's minimum and maximum and the import durations use the same `NumberField`; `tests/number-input.test.ts` covers the bounds they pass.

## Agenda and dashboard feedback of October 7, 2026 (PR #37, headless Chromium)

The user sent screenshots and a screen recording. Each change was checked by Claude Code in headless Chromium (fr-CH, Europe/Zurich) against the production build, through a temporary Playwright journey that ran after the E2E suite and saved screenshots: French throughout, English where labels changed, at 1280–1920 px and 390 px. The temporary journeys were not committed. These are agent checks, **not user acceptance**.

- **Sections.** "+" between two rows offers "Section — Réunir les blocs qui suivent sous un titre". Inserting it above "Inclusion" gathered the four following blocks under "Nouvelle section", with the header "09:10 – 09:50 · 40 min" and the footer "Ajouter une activité à la section · ou glissez un bloc ici". Renamed in place, collapsed (its group hidden too) and removed ("Retirer la section"). Blocks were dragged onto a header, a row and a footer, and moved with the arrows across a section edge. The visitor link and print announce a section that contains a group once. At 390 px the remove button sits beside the title and the times on the line below. Renaming a collapsed section keeps it collapsed; renaming it to its neighbour's name merges them and "Annuler" splits them again.
- **Planned vs actual.** After a run with early, on-time, late and very-late blocks, each time cell showed the actual chip, the gap ("−2 min" blue, "=" grey, "+4 min" amber, "+6 min" red) and "prévu N min". Section and group headers, the day pill and the end of the agenda read "Prévu 1 h 30 min · réel 1 h 40 min +10 min". Versions & activité › Déroulés shows the same gap, "1 h 15 min de retard" in red for a very late run.
- **Minimap.** A group of four activities (5, 17, 32 and 16 min) is drawn as a light frame with its activities stacked inside in their own colours; parallel rooms side by side. During a run the finished activities fade and the current one is outlined with its live fill. A click on an activity inside a collapsed group or another room tab opened it and focused its title.
- **Closing reminder.** After finishing "Bilan E2E" with the timer, the dashboard showed the banner "3 séances terminées ne sont pas encore clôturées" (other journeys had finished sessions too) and the card reminder "Séance terminée · Clôturer ?". The reminder opened the closing dialog; "Clôturer la séance" showed "Séance clôturée : elle compte désormais dans le rapport des séances." and the card "Clôturée". The "À clôturer" filter and its empty state were checked in French and English.
- **Workspace kept.** In "Équipe E2E", a session was created, then "Toutes les séances" and a reload both kept "Équipe E2E" selected, with the address `/?workspace=<id>`. Covered by an E2E journey.
- **Folder list.** At 1920×910 the folder list grew from about 156 px to 271–351 px, with the avatar beside the name in the footer. At 900×480 the whole sidebar still scrolls.
- **"Gérer l’espace".** "Membres et invités" shows names and e-mails in full at 700 and 1280 px; at 390 px the role selector and the trash share one line under the name.
- **MCP panel and checkboxes.** In "Connecteurs IA (MCP)" each checkbox sits on its text's line, with the open session first, "N séances sélectionnées sur M", the permission explanations and the read-only warning. The same alignment was checked in the closing dialog, document import, the export block filter and PowerPoint notes option, and "Word en paysage".
- **Still to check by the user (real browser, Windows):** native drag-and-drop with a mouse; keyboard and screen-reader passes on the minimap and section headers; the folder list and the footer name in Segoe UI at 100 % and 125 %; a team workspace's administrator and editor seeing the reminder on a colleague's session; the MCP panel inside the assistant on an installation with an LLM; Firefox for the nested minimap layout. In this headless environment two-digit durations in idle duration fields render clipped ("2( min"); that is unchanged by PR #37 and was not seen in the user's screenshots.

## Feedback of October 9, 2026: text fields, run following, always-on-top window (gstack `/investigate`, headless Chromium)

The user sent four screenshots and two screen recordings (not readable by the agent; the reports were taken from the user's descriptions). Replayed by Claude Code in headless Chromium (fr-CH, English where labels changed) against the production build and a scratch SQLite database, through throwaway Playwright scripts; the committed checks are the unit tests and E2E journeys listed in the handoff. These are agent checks, **not user acceptance**.

- **Card description cut.** The card's description box was 37 px high with a two-line clamp, but paragraphs inherit `line-height: 1.7` (22.1 px at 13 px), so two lines needed 44 px and the second lost its bottom. After the fix the box is exactly two of its lines (39 px).
- **Formatting bar.** Before: clicking the second line of a long block description moved the text 68 px down (the bar wrapped to two rows above it) and put the caret at the end of the text (offset 350 of 350); Tiptap's `autofocus: "end"` also scrolls the page there when the end is off screen. After: the text stays at the same position (381.75 px before and after), the bar floats on one row over the block title, the caret lands at the click (x 507 for a click at 510, second line), the page does not scroll. With the description 10 px from the top of the window the bar goes below the text.
- **Spaces removed.** The autosave (0.8 s after the last key) sends the draft through the session schema, whose `client` (and titles, labels) are trimmed, and the saved copy replaced what was on screen: typing "Acme ", pausing, then "Corp" gave "AcmeCorp". The folder field lost a trailing "/" the same way. After: "Acme Corp" and "Clients/Acme".
- **Following the run.** In a demo session at 1280×600, starting the timer scrolled the first block under the sticky timer (scrollY 0 → 503), and each "Bloc suivant" brought the next one up (654, 915, 1066). Scrolled back to the top, "Bloc suivant" left the page at the top. A visitor link at 1280×600 opened on the current block and kept it in view over four blocks (scrolling when it got low).
- **Always-on-top window** (popup fallback, same content and CSS; Document Picture-in-Picture is unavailable headless). At 1458×56 (the thin strip of the screenshots) the block title is 20.6 px and the countdown 36 px on one line with "Dans le temps prévu", "Fin prévue" and "reste" (before: 12 px and 18 px); 1458×110: 27.8 px and 49 px, with "EN CE MOMENT" and "1 / 8 · Jour 1" under the title; 600×200: 22.7 px and 54 px, the title on two lines; 1536×470: 54 px and 131 px (before: capped at 22 px and 45 px); 300×860: a centred column, countdown 96 px. No element left the window or was cut at these sizes, in French and in English. The dock menu lists the four edges, "Taille d’origine" and "Fermer"; in the popup, "Bandeau en bas de l’écran" moved and resized the window (headless reports a 600×200 screen, so the real position is for the user to check).
- **After Codex's review:** in "Détails du bloc" (1280 px window, panel 861–1280 px) the bar was 495 px wide and its first buttons (bold, italic, underline) were cut off at the panel's edge; it now wraps onto two rows inside the panel (870–1273 px). A 40-line block description in "Détails du bloc", scrolled so its top is out of view (field 228 px above the panel to 1044 px, panel 73–700 px): clicking the visible text puts the bar at the top of the panel (78–146 px), over the text. A session run on its second day, reloaded, opens on "Jour 2" with the current block in view, and a visitor link opened then shows that day's current block.
- **After Codex's third review:** popup window, facilitator, demo session renamed so its first block is short, at a run's start ("Dans le temps prévu", "reste 1 h 38 min"). Before: under "Pause" or "Bilan" at 800×64, 900×70, 1000×80 and 1400×110 the status line did not fit beside the title, the position took a third line and the content left the window (title from −2 px at 900×70). After: 0 of 440 sizes (200–1400 × 52–450 px) with an element outside the window or the status line over the countdown, for "Pause", "Bilan" and "Tour de table et attentes"; 0 of 528 with the demo's titles. "Pause" at 200×350 shows everything with its title on one line (title 20.8 px, countdown 62.6 px). Editing bar: a description opened on a linked word at 800 px gains "Retirer le lien" (bar 495 → 525 px); it now spans 250–775 px (before: ended at 805 px). Following: a "Bloc suivant" pressed while the follow scroll is still moving still brings the next block into view (296–412 px in a 600 px window).
- **Still to check by the user (real browser, Windows):** the always-on-top window in Chrome or Edge: its text growing while it is resized, the dock button turning it into a strip or a column (the browser decides how far it can grow, about 80 % of the screen, and the person drags it to the edge), and its position remembered at the next opening; the agenda following the run during a real session (a description being typed in must not be interrupted); the formatting bar near the sticky timer while a session runs; the card description in Segoe UI at 100 % and 125 %.

## Optional AI

- Used an isolated local mock implementing the OpenAI-compatible contract; no organizational LLM endpoint was provided.
- Checked the current-session, workspace, all-authorized-sessions, and selected-sessions context choices. Private-column inclusion was unchecked.
- Requested a ten-minute activity. Its proposed title and duration appeared before any agenda mutation: the agenda still had two blocks. Only clicking Apply added the third block.
- Reloaded, reopened the conversation, and found the prompt and Applied status preserved. This verifies the integration flow and approval boundary, **not the quality or compatibility of the organization's real model**.

## Automated evidence and remaining environment checks

- `npm run check`: 219 tests passed on SQLite, both TypeScript projects passed, and the production build succeeded.
- The same 219 tests passed on PostgreSQL. The dependency audit reported zero vulnerabilities.
- Private projections, roles, concurrent writes, imports, exports, optional services, and lifecycle rules have unit/API coverage. This evidence does not mean that every scenario was run by hand.
- Linux runtime checks passed with an arbitrary unprivileged UID and a read-only root filesystem. A local build of the exact Dockerfile was blocked by the Docker engine's registry networking; GitHub's image build is tracked separately.
- On the original personal repository, GitHub CI and Security jobs did not start: the account was locked due to a billing issue, as shown in the run annotations. No hosted build, CodeQL, or Trivy success is claimed for those runs. The subsequent move to the organization repository has separate workflow results.
- On the organization repository, [CI run 35876559322](https://github.com/republique-et-canton-de-geneve/MeetLoom/actions/runs/35876559322) passed every job, including both database suites and deployment manifests. [Security run 35876559885](https://github.com/republique-et-canton-de-geneve/MeetLoom/actions/runs/35876559885) successfully built the exact image and verified arbitrary-UID/read-only-root operation. CodeQL analyzed the source but GitHub rejected the upload because Default setup was already enabled alongside the custom advanced workflow; this is not recorded as a successful CodeQL run.
- That first container scan reported four HIGH vulnerabilities in the base image's bundled npm dependencies. The runtime image subsequently removed npm/npx after dependency installation, and the SARIF action was corrected to honor the HIGH/CRITICAL filter without weakening that blocking policy.
- For commit `4d2b6b96a8ec0339849d806e9b49dde54db07e74`, [CI run 35877168096](https://github.com/republique-et-canton-de-geneve/MeetLoom/actions/runs/35877168096) passed all jobs. [Container job 107235972949](https://github.com/republique-et-canton-de-geneve/MeetLoom/actions/runs/35877168133/job/107235972949) passed the exact Docker build, arbitrary-UID/read-only-root smoke test, and Trivy gate for fixable HIGH/CRITICAL vulnerabilities. After the user approved switching to the advanced workflow, [CodeQL job 107258431671](https://github.com/republique-et-canton-de-geneve/MeetLoom/actions/runs/35877168133/job/107258431671) successfully uploaded its analysis. Its 11 rate-limit alerts and three unused imports prompted the checkpoint correction; successful execution alone was not treated as a clean security result.
- Real LLM, OIDC, SMTP, native Office rendering, audible playback, and the PowerPoint overlay need checks in the intended environment. No release or OpenShift deployment was performed.
- Security checkpoint: local `npm run check` passed with 225 tests, both TypeScript projects, and the production build. Six additional HTTP/API tests exercise rate-limit responses and expiry, IPv6 aggregation, account isolation across IP changes, shared profile/deletion budgets, and the explicit test-only bypass. The dependency audit reported zero vulnerabilities. No new browser UI behavior was introduced by this correction; the manual browser evidence above remains separate from these automated checks.
- Hosted verification of code commit `10b4f1a28e0b0d27429f0c541675263d2f9ea1e8`: [CI 35885304817](https://github.com/republique-et-canton-de-geneve/MeetLoom/actions/runs/35885304817) passed every job, including PostgreSQL. [Security 35885304655](https://github.com/republique-et-canton-de-geneve/MeetLoom/actions/runs/35885304655) passed the exact Docker build, arbitrary-UID/read-only-root runtime check, Trivy, and CodeQL. The separate CodeQL findings check `107264308348` also passed. The pause requested by the user follows this completed checkpoint; the final documentation-only follow-up records these results.
- Continuation checkpoint (branch `claude/epic-pascal-3gk99i`): local `npm run check` passed with 228 tests, both TypeScript projects, and the production build. The same 228 tests passed on a disposable PostgreSQL 16 database. Formatting checks passed and the production dependency audit reported zero vulnerabilities. Three new tests cover rate-limiter store shutdown when an application closes or fails to assemble. Hosted CI does not run on a pull request targeting `codex/meetloom-v1`; hosted results for these commits are expected once they reach that branch.
- Acceptance round 1 (`codex/meetloom-v1`): local `npm run check` passed with 251 tests, both TypeScript projects, and the production build. The same 251 tests passed on PostgreSQL 16, and formatting checks passed. Hosted checks run when these commits are pushed to `codex/meetloom-v1`.
- Acceptance round 2 (`codex/meetloom-v1`): local `npm run check` passed with 272 tests, both TypeScript projects and the production build; the same 272 tests passed on PostgreSQL 16; formatting checks passed.
- Acceptance round 3: local `npm run check` passed with 273 tests, both TypeScript projects and the build; the same 273 tests passed on PostgreSQL 16; formatting checks passed.
- Acceptance round 4: local `npm run check` passed with 275 tests, both TypeScript projects and the build; the same 275 tests passed on PostgreSQL 16; formatting checks passed.
- Acceptance round 5: see the handoff for the automated results of this round.
