# Assign facilitators and invite people

## Assign blocks

The **Facilitator** field of a block accepts up to 20 people among the session's collaborators, including people who were invited and have not created their account yet. Free text stays available for a team, or for someone without an account.

An assignment never gives access. Removing someone from the session ends their access even if their name stays on a block.

## Invite someone to a session

In **Share**, the owner adds a person by email address and chooses a role for this session only:

| Role        | Can                               |
| ----------- | --------------------------------- |
| Editor      | Edit the agenda and run the timer |
| Facilitator | Run the timer, read and comment   |
| Viewer      | Read and comment                  |

Someone who already has an account gets access immediately. For a new person, MeetLoom creates an invitation; only an application administrator, or an administrator of the session's workspace, can do that.

- **Sending.** With SMTP configured, the invitation is emailed. Without it, copy the link and send it privately. The link is shown only once, when the invitation is created.
- **Validity.** 72 hours. Sending the invitation again replaces the previous link and keeps the assignments.
- **Before the person signs up.** They appear in the facilitator list immediately, so you can prepare the agenda without waiting. Their assignments remain theirs once they accept.
- **Several invitations.** If another invitation already created the account, the person signs in and accepts the others with that account. Organizational sign-in works too, with the `invited` or `automatic` [account policy](services-auth-mail.md#oidc).
- **Revoked or expired.** The person disappears from the list of people to assign. Names already on blocks stay there.

## What visitors and copies contain

Visitor links never reveal identifiers, email addresses or photos. At most, they show the names on a block, if the facilitator column is public.

Importing, duplicating, or copying blocks to another session keeps the names as plain text, without the link to the accounts: an assignment belongs to its session.
