# User guide

How to prepare a session, share it, run it with the timer and close it. The interface starts in French; the globe button (**FR** / **EN**) switches the language.

- [Your first session](#your-first-session)
- [Build the agenda](#build-the-agenda)
- [Save and work together](#save-and-work-together)
- [Choose what visitors see](#choose-what-visitors-see)
- [Invite your team](#invite-your-team)
- [Share with visitors](#share-with-visitors)
- [Discuss](#discuss)
- [Run the session](#run-the-session)
- [Keep the timer above your slides](#keep-the-timer-above-your-slides)
- [Sounds](#sounds)
- [After the session](#after-the-session)
- [Forms and feedback](#forms-and-feedback)
- [Export, import and AI](#export-import-and-ai)
- [History](#history)
- [Two agendas side by side](#two-agendas-side-by-side)
- [Account and administration](#account-and-administration)

For a countdown without a saved agenda, see [quick meetings](quick-meetings.md): drop an Outlook or calendar invitation on the home page.

## Your first session

1. On the dashboard, choose **New session**, or open the ready-made example with **Explore an example**.
2. Give it a title, a date and a start time.
3. Add blocks with a title and a duration. Every later time follows.
4. Mark each column **Team only** or **Team & visitors** in **Columns**.
5. In **Share**, invite colleagues or create a visitor link.
6. On the day, click **Run session**.

## Build the agenda

**Blocks.** Edit the title, the duration (whole minutes) and the description in place. Press Enter in a title to add a block after it, Alt+↑ or Alt+↓ to move it, and Ctrl+D (⌘D) to duplicate it. Hover the line between two blocks and click it to insert a block, a group, a section, a note or parallel activities there. The trash icon deletes a block; **Undo** brings it back.

**Times.** The first block always starts at the day's start time: changing one changes the other. To fix another start time, hover it and click the padlock. A locked time never moves the blocks before it, so the agenda shows a free gap or an overlap. Durations of groups and parallel activities are calculated.

**Groups and parallel rooms.** A group is a frame around blocks. Parallel activities show one tab per room, plus an overview, and last as long as the longest room. Drag blocks in or out: a green line shows where they will land. Groups and rooms can be nested, up to five levels.

**Sections.** A section is a heading over the blocks that follow it, up to the next section. Its header shows its times and total duration. Rename it in place, collapse it, or remove it without deleting its blocks. Giving a section the name of its neighbor merges them. A section disappears with its last block.

**Moving blocks.** Use the handle, the arrows in the block's details or Alt+↑ / Alt+↓. At the edge of a section, the arrows first move the block across that edge. Select several blocks to move, group or categorize them together.

**Several days.** **Add day** adds one. **Overview** shows all days on one page, to move blocks between them. The outline in the sidebar follows the agenda: click a block to jump to it, even inside a collapsed group or another room.

**Preparation.** The **Preparation** panel gathers the tasks and materials written in the blocks of the day.

## Save and work together

Changes save automatically, and the header says when everything is saved. Several people can edit at once: changes to different fields are merged. If two people change the same field, MeetLoom keeps your version on screen, lets you export it, and asks before loading the other one.

Leaving the editor waits for the save. If a field is invalid or the network fails, the session stays open with a message: do not close the tab before the error is gone. More in [concurrent editing](collaboration.md).

## Choose what visitors see

The **Columns** panel has two separate settings for each column:

- **Shown** or **Hidden**: whether it appears in your editor.
- **Team only** or **Team & visitors**: who may read it. The server removes team columns before sending anything to a visitor.

A column hidden in your editor can still be public. Choose **Team only** to protect its content.

A new session has two public columns, Description and Facilitator. The others are for the team: Speaker notes, and five that are hidden until you need them (Additional information, Objectives, Materials, Instructions, Background).

People with a visitor link always see titles, times, the session description, and the names of sections, rooms and categories. Do not write anything confidential there.

## Invite your team

Everyone invited to a session reads its team columns. The role decides the rest:

| Role                       | Team columns | Edit the agenda | Run the timer | Manage access |
| -------------------------- | ------------ | --------------- | ------------- | ------------- |
| Owner                      | Yes          | Yes             | Yes           | Yes           |
| Editor                     | Yes          | Yes             | Yes           | No            |
| Facilitator                | Yes          | No              | Yes           | No            |
| Viewer                     | Yes          | No              | No            | No            |
| Visitor without an account | No           | No              | No            | No            |

The owner adds people in **Share → Team**. Someone who already has an account gets access at once. For a new person, an administrator of the application or of the workspace creates the invitation. Its link works once and for 72 hours. The person can be assigned to blocks before accepting it: see [facilitators](participants.md).

When the server has an email service, MeetLoom sends the invitation and says so. Otherwise, copy the link shown and send it yourself.

To share many sessions with the same people, use a [workspace](workspaces-and-lifecycle.md).

## Share with visitors

In **Share → Visitor links**, the owner creates a link that opens the agenda without an account. Choose for each link:

- the layout: **Visitor**, with the public columns, or **Simple agenda**, with titles, times and progress only;
- the days, public pages and published forms it contains, and what it opens on;
- whether visitors can write comments;
- a label for you, and an expiry date.

**Show link** gives the address, the QR code and a preview of the real visitor page, at any time. The page follows the timer live, and can be printed or shown full screen.

Anyone who has the address can open it until it expires. **Disable** suspends a link, and **Revoke** ends it: open pages clear within seconds. What someone already read, printed or copied stays with them.

A link created before version 0.1.2, or imported from another installation, cannot show its address. **New address** replaces it and keeps its settings and comments; the old address stops working.

## Discuss

**Discussion** (the speech bubble in the toolbar) lists every conversation of the session, the latest next to the message box. Each one says who reads it:

- **Participants**: people with that visitor link, and your team. The link must allow comments.
- **Team**: the people of the session only.

The message box asks for the audience of a new conversation, the link and the block it concerns. Enter sends and Shift+Enter starts a new line. In a team conversation, `@` mentions a colleague. **Mark as resolved** folds a conversation without hiding it. Visitors see your messages marked **Organizers**.

The bell gathers mentions, messages and visitor comments. Several visitor comments on one session make a single notification that counts them. A short chime plays for the team, never for visitors; a button in the bell's panel turns it off in that browser. Details and limits are in [discussions and notifications](team-comments.md).

## Run the session

Open the day and click **Run session**. **Timer start** offers two references:

- **Start now**: the first block starts when you click.
- **From scheduled time**: the timer follows the day's start time. It counts down if that time is still ahead, and catches up if it has passed.

The timer is shared by everyone who opens the session, and reloading the page does not reset it. Owners, editors and facilitators can pause, resume, go to the next or previous block, add 1 or 5 minutes, and turn on **Automatically advance to the next block**. The agenda scrolls with the current block, unless you scrolled away or are typing.

**On time or late.** Under the progress bar, a badge says whether the day is on schedule, late or early, with the **expected end** and the time left. The reference is the plan at the moment you started. Overruns, pauses, added minutes and durations changed during the session all move the expected end.

**Going back.** Moved on too early? **Previous block** resumes the earlier block with the time already spent on it, detour included. The block you leave starts fresh when you return to it.

**Automatic advance came too soon.** Use **+1 min to previous** or **+5 min to previous**. If the new duration covers the present moment, the timer returns to that block.

**Parallel activities** are one step that lasts as long as the longest room. Locked times are not waited for: add a break block, or pause, if you need one.

**Several days.** Each day is its own run. Finish it and start the next one, or pause in the evening and resume in the morning.

**Forgotten timer.** A running timer stops by itself 24 hours after the end of its current block, if nobody touched the session in the meantime. A paused one stops after 7 days. The team is notified, and the run is kept.

The bar turns orange when 20% of the block is left and red at 5%. These colors do not depend on the sound settings.

## Keep the timer above your slides

Click **Always-on-top window** and move the small window to your presentation screen. Keep the MeetLoom tab open. The window shows the current block, the countdown and the schedule. Facilitators can pause and change block from it.

Resize it: the text follows, and the countdown always stays visible. **Dock to a screen edge** shapes it as a strip or a column that you then drag to that edge. **Original size** restores it.

This window needs Chrome or Edge on a computer. Elsewhere, MeetLoom opens an ordinary window that slides can cover. On Windows, PowerToys Always On Top (`Win+Ctrl+T`) can pin it. The browser always shows the site's address at the top of the window; MeetLoom cannot hide it.

Test it with your slides, full screen and with both monitors, before an important session. In a video call, sharing only the PowerPoint window leaves the timer out: share the whole screen if participants should see it.

## Sounds

In **More actions → Settings & sounds**, choose a warning before the end of each block, in minutes or as a percentage, a sound at the end, the tone and the volume. If a block is shorter than the warning, only the end sound plays.

Each device decides whether it plays sounds. Starting the timer turns them on for your browser; other people click the speaker icon. Visitors' pages stay silent. A browser or a sleeping computer can block a sound: use **Preview sound** beforehand.

## After the session

**Compare.** Once a block is over, its time shows the actual duration, the gap and the planned duration. Groups, sections and the whole day do the same when all their blocks are done. Values are rounded down to whole minutes; hover to see the seconds.

**Reuse the durations.** **Use actual durations** writes them into the agenda. **Restore the starting plan** puts back the plan you started with.

**Past runs.** Every finished run is kept with its plan and its actual durations, in **More actions → Version history → Runs** or through **See past runs**. The first run of a day keeps its initial plan, whatever changes later. **Restore this plan** or **Apply these actual durations** brings one back into the agenda.

**Close.** **More actions → Close or delete session** freezes the agenda and counts the session in the **Session report**. The dashboard reminds you when a session is over. See [workspaces and recovery](workspaces-and-lifecycle.md#close-a-session).

## Forms and feedback

In the sidebar, below the days, **Form** adds a questionnaire and **Page** a free text page, for a brief or a report. **Feedback (ROTI)** adds a ready-made form: was this time worth it, from 1 to 5, and a free comment.

A form has short, long, single-choice, multiple-choice, scale, matrix and image questions. Its **Publication** tab opens it and gives its link and QR code. Later changes stay in your draft until you publish again. Decide there how people are identified: signed-in accounts automatically, only if they agree, or never.

Owners and editors read the answers and export them to CSV. Images are visible only in the detail of an answer. A photo can identify someone even in an anonymous form.

You can also add a published form to a visitor link, or put its QR code on a slide when you export to PowerPoint.

## Export, import and AI

**Export** creates a PDF through the print dialog, an editable Word document, a PowerPoint outline or a CSV file. Choose the audience first: a document for participants never contains team columns. **Copy table** copies the agenda for a spreadsheet or a message. See [exports](exports.md).

**More actions → Import agenda** reads MeetLoom JSON, Word, PowerPoint, Excel, PDF with text, CSV and plain text. Check the result, then add it as new days. Imported notes stay private. **Export JSON** saves the whole session, team columns included.

The **AI assistant** appears when an administrator has connected an AI service. It drafts or improves blocks, dates, pages and forms, and changes nothing until you click **Apply**. You choose which sessions it reads and whether it sees internal notes. See [AI and import](ai-and-import.md).

## History

**Undo** and **Redo** cover your recent changes. For the rest, open **More actions → Version history**:

- **Versions**: automatic ones, and those you name with **Save a named version**. Restore a whole session or one day, or copy an old day as a new one. Stop the timer before you restore the session or the day it is running.
- **Activity**: who changed what.
- **Runs**: finished runs.
- **Deleted**: blocks, days, pages and forms deleted in the last 72 hours.

A deleted session stays in the dashboard's trash for 30 days.

## Two agendas side by side

Click the button with this name next to **Your agenda** in the sidebar, then choose the other session. Drag blocks from one to the other to move them; hold Ctrl (⌘ on a Mac) to copy. You can also tick blocks and use **Copy blocks** or **Move blocks**.

You need to be able to edit the destination. From a session you can only read, you can copy. Both agendas are saved first, and nothing moves if one of them has changed. Team columns stay private. **Extract this day to a new session** splits a day off.

## Account and administration

**Account & team**, or your name at the bottom of the sidebar, opens your profile: language, time zone, photo, notifications and password. **Report a problem** sends a description to the administrators. You follow its status on the same page and need no GitHub account.

Administrators also find there:

- **Current activity**: sessions running now, who is editing, visitor links being followed, and the installed version. Check it before an update.
- **Accounts and invitations**: create an invitation, disable an account, change a role, create a password recovery link.
- **Installation settings**: who may create an account, the optional services in use, and an **Announcement** shown at the top of every page. The announcement is public, even before sign-in.
- **Backups and data**: scheduled backups, recovery of one session, full restore, encrypted export and import.
- **User feedback**: reported problems and ideas, with a status their author can see. **Create a GitHub issue** prepares a draft in your own browser, without the author's name.
- **Logs**: what failed on the server and why, without passwords or content.

The [operations guide](operations.md) covers these pages for the people who run the server.
