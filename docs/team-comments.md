# Discussions and notifications

Everything people write about a session is in one place, the **Discussion** panel of the editor. This page explains who reads what, how notifications work and which limits apply. The [user guide](user-guide.md#discuss) covers daily use.

## Two audiences

| Conversation     | Who reads it                                                          | Who can start one, answer and resolve it                                           |
| ---------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **Team**         | Everyone who can open the session with an account, viewers included   | The same people                                                                    |
| **Participants** | People with one visitor link that allows comments, and the whole team | Visitors start and answer; the owner, editors and facilitators do too, and resolve |

Team conversations are stored in `comments` and visitor conversations in `visitor_comments`, with separate routes: a private message cannot appear through a public link. Each visitor link has its own conversations. The panel names the link next to each one, and visitors see answers from the team marked **Organizers**.

The panel lists the latest conversation next to the composer. It filters by audience (**All**, **Participants**, **Team**) and by block, loads 20 older conversations at a time, and shows the first message of a long one with its 15 latest replies. A resolved conversation stays in place, folded; reopening it allows new replies. Resolving a team conversation checks its revision, so that it never hides a reply that has just arrived.

## Mentions

Type `@` in a team message or in a block's text and choose a collaborator. The mention stores the account's identifier, not just its name. Only people who can currently open the session are suggested and notified. A name coming from an imported file never notifies anyone.

Completing a task that mentions someone notifies this person: one notification per block and save, even if several boxes were checked.

## Notifications

| What happened                                            | Who is notified                     |
| -------------------------------------------------------- | ----------------------------------- |
| A team message or reply                                  | The other people of the session     |
| A mention, or a completed task that mentions someone     | The person mentioned                |
| A visitor's comment                                      | The owner, editors and facilitators |
| A timer left running or paused and stopped by the server | The owner, editors and facilitators |
| A problem report                                         | The other administrators            |
| An administrator changes the status of a report          | Its author                          |

Nobody is notified of their own actions. Visitor comments, reports and stopped timers are grouped: an unread notification counts the new events ("3 new visitor comments") instead of repeating itself.

The bell checks every 15 seconds and whenever the window comes back to the front. It plays a short chime for something new, unless the notification sound is turned off in that browser. It lists the 100 most recent notifications, and **Mark all as read** covers the older ones too. The profile option **Show mention notifications** hides mentions and completed tasks without deleting them.

A notification never contains the text of a message. Access is checked each time the list is read, so removing someone from a session also removes its notifications from their list. A change to a block and its notifications are saved in the same transaction: a rejected save notifies nobody.

Notifications work without any external service. With [SMTP](services-auth-mail.md#digests-and-reminders), people can also choose an hourly email digest and a reminder before their sessions.

## Limits

- 4,000 characters per message and 50 mentions
- 500 messages per team conversation and 10,000 team conversations per session
- 2,000 messages per visitor link, answers from the team included
- 20 visitor messages per minute from one network address, for each server instance
- 1,000 team notifications and 200 grouped notifications kept per account

Conversations become read-only when the session is closed. Tests: `tests/comments.test.ts`, `tests/app-notifications.test.ts`, `tests/sharing.test.ts`, `tests/public-quotas.test.ts`.
