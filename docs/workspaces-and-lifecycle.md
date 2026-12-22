# Workspaces, closing and recovery

Exact rules for workspaces, folders, closed sessions, archives, trash and versions. For the everyday steps, start with the [user guide](user-guide.md).

## Workspaces and access

A session is personal or belongs to one workspace. **Create workspace** makes you its administrator. **Manage** changes its name, organization, logo and members.

| Role in the workspace | Can                                                                |
| --------------------- | ------------------------------------------------------------------ |
| Administrator         | Manage settings and access; create, edit and close sessions        |
| Editor                | Create, edit and close sessions                                    |
| Viewer                | Read every session of the workspace                                |
| Session guest         | Open only the sessions shared with them, with the role given there |

The **Members and guests** tab shows which sessions each person can open, and removes all their access to the workspace at once.

- **Owners keep their rights.** The owner of a session keeps it whatever their workspace role. To remove their access, first move the sessions they own or transfer them.
- **One administrator at least.** A workspace always keeps one active administrator.
- **Adding someone.** An existing account gets access immediately. For a new person, MeetLoom creates an invitation link valid for 72 hours. With SMTP configured, the invitation is emailed; without it, copy the link and send it yourself.
- **Moving a session.** **Change workspace** is reserved for the session's owner. Members of the destination gain access; individual access and visitor links are kept.
- **Deleting a workspace.** It must be empty.

### The dashboard's workspace selector

It shows all accessible sessions, personal sessions only, or one workspace. The choice is kept when you come back from a session or from the account pages, and after a reload. Its address (`/?workspace=…`) can be bookmarked, and stays in place when you sign in with a password from it. The browser remembers each account's last choice; if site data is blocked, the choice lasts until the tab is reloaded.

A workspace you can no longer open falls back to all workspaces. Accepting an invitation also opens all workspaces, so that what was just shared is visible. The email telling an existing account it was added to a workspace opens that workspace.

### Folders

Folders and subfolders stay even when they are empty. Personal folders belong to your account. Editors and administrators manage team folders; viewers see them; guests see only the paths of the sessions they can open.

Renaming a folder moves its subfolders and files their sessions accordingly, closed sessions included. Agendas and permissions do not change. A folder can be deleted once it and its subfolders contain no session, archived ones included.

### Recent and unread sessions

The **Activity** filter finds recently opened sessions, unread changes, or sessions **To close**. A green dot means that the session changed since you last opened it. These markers are personal: opening a session does not mark it as read for anyone else.

## Defaults for new sessions

In **Manage → Organization and defaults**, choose the columns and their visibility, the categories, the timezone and start time, and the export preferences. You can also copy the settings of a session: columns and layout, categories, pages, forms, sounds and scheduling. To start every session with the same page or form, prepare it in one session, then copy that session's settings.

Defaults apply only when a session is created; existing sessions do not change. Copied pages, forms and questions receive new identifiers, and responses and publication links are never copied. Before saving content that comes from another session, check that every member of the workspace may see it.

The logo is a PNG, JPEG or WebP image of at most 85 KB, stored in the application. A team export may contain internal columns.

## Close a session

Stop the timer, then open **Close / delete** in the dashboard's actions, or **More actions → Close or delete session** in the agenda. Choose who facilitated, then close.

Only closed sessions count in the **Session report**. Once closed:

- the agenda, the timer and the comments are read-only;
- forms accept no more responses;
- visitor links still show the agenda;
- the owner, a workspace administrator, or an application administrator who has access to the session can reopen it.

Duplicating a closed session creates a new personal session, open and without the visitor links.

The **Session report** gathers the closed sessions you can open, filtered by closing date, facilitator and tag. It separates planned time from time measured by the timer; a session run without the timer counts only as planned time.

### The reminder to close

People who can close a session (owner, editors, workspace administrators and editors) see a reminder once it is over: **Session over · Close it?** on the session, and a banner that counts those of the selected workspace. **Show sessions to close** lists them all: it applies the **To close** filter and clears the folder, search and role filters. **Show all sessions** goes back.

A session counts as over in either of these cases:

- its timer finished on the agenda's last day, after at least one step;
- that last day is past in the agenda's timezone, and the session was created before that day.

The last day is the latest date in the agenda. When several days share that date, it is the last of them that contains a timed activity.

There is no reminder for a session that is archived or closed, whose timer is running or paused, or that has no timed activity.

| Situation                                                | What to do                                                                     |
| -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| New session never dated, or copy that kept its old dates | No reminder until you set a date after the creation day, or the timer finishes |
| Held on the day it was created, without the timer        | No reminder: close it from the actions menu                                    |
| Created afterwards, to record a past meeting             | No reminder: close it from the actions menu                                    |
| Postponed, with its old date                             | Reminder shown: correct the date, or archive or close the session              |

## Archives and trash

|                | Archive                           | Trash                                                            |
| -------------- | --------------------------------- | ---------------------------------------------------------------- |
| Purpose        | Tidy the dashboard                | Delete, with a way back                                          |
| Access         | Unchanged, visitor links included | Removed for everyone; agenda and form links stop working         |
| Session report | An archived session is not closed | Hidden                                                           |
| How to undo    | **Unarchive**, at any time        | **Restore**, within **30 days**, by the people who can delete it |

The owner, a workspace administrator, or an application administrator who has access to the session can delete it and restore it. Stop the timer first.

Restoring brings back the members, the sharing and the closed state: a closed session comes back closed.

After 30 days, restoring is refused. The session and everything attached to it (comments, versions, responses, links) are then deleted in batches, when someone opens or uses the trash. A backup may still contain a copy, according to its own retention.

## Versions and deleted items

**More actions → Version history** has four tabs:

- **Versions:** 100 automatic versions, and up to 100 named ones that stay until you delete them. Save your changes before naming a version. A day can be restored in place of the current one, or copied as a new day.
- **Activity:** the last 1,000 saves, with their author and what changed.
- **Runs:** each finished run, with its starting plan and its actual durations.
- **Deleted:** a day, block, group, page or form can be restored for **72 hours**. A group comes back with its content, except for the blocks that were moved elsewhere in the meantime.

Stop the timer before restoring the day it is running on; copying a past day as a new day does not disturb it. Restored content that was private stays private, and a restored form is not published again by itself.
