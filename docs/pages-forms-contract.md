# Pages and forms

How pages, forms and responses are stored, published and protected. The rules live in `shared/content.ts` and `server/content-api.ts`; the interface in `PageEditor`, `FormEditor`, `PublicForm` and `FormResponseSummary` under `src/`.

## Agenda data

Pages and forms are optional parts of a session, so an older agenda opens without a migration:

```ts
interface SessionPage {
  id: string;
  title: string;
  visibility: "team" | "public"; // team by default
  sections: { id: string; content: string }[]; // rich text
}
interface QuestionBase {
  id: string;
  title: string;
  description: string; // rich text
  required: boolean;
}
type FormQuestion = QuestionBase &
  (
    | { type: "short" | "long" | "image" }
    | { type: "single" | "multiple"; options: { id: string; label: string }[] }
    | {
        type: "scale";
        min: number; // 0 to 10
        max: number;
        minLabel: string;
        maxLabel: string;
      }
    | {
        type: "matrix";
        rows: { id: string; label: string }[];
        options: { id: string; label: string }[];
      }
  );
interface SessionForm {
  id: string;
  title: string;
  description: string;
  identityMode: "automatic" | "optional" | "anonymous";
  questions: FormQuestion[];
}
// Session.pages?: SessionPage[]
// Session.forms?: SessionForm[]
// Session.contentOrder?: {kind:"day"|"page"|"form"; id:string}[]
```

Identifiers are stable, so links to a section or a question survive edits and reordering. Without `contentOrder`, days come first, then pages, then forms. When present, it may only name existing items, once each, and `orderedContent` appends the missing ones. Deleting an item removes its reference.

Limits: 30 pages, 30 forms, 100 sections per page, 100 questions per form, 30 options and 30 rows per question, 200 characters per title, 30,000 characters per description or section, and 1,000,000 characters for the whole session.

Responses use question, option and row identifiers, never their position. Imports create new identifiers and force pages to `team`. Duplicating a session copies neither responses nor publications.

**+ Feedback (ROTI)** inserts a ready-made form (`newFeedbackForm`): a required 1 to 5 scale and an optional comment.

## Publications and responses

Responses are stored outside the session. They appear in no version, no agenda save and no public page.

- `form_publications` holds one publication per form: the hash of its token, whether it is open, the published definition and a revision. The token is returned only when the publication is created or its link replaced. The published definition is separate from the draft, so editing a question never changes the meaning of answers already received.
- `form_responses` keeps, with each response, the definition it answered. An export stays readable after a question is renamed or deleted. Anonymous responses store no account, IP address or browser.
- The browser sends a random submission identifier, so a retry does not create a second response. It identifies a submission, not a person: nothing prevents someone from answering an anonymous form twice.

| Route                                                          | Who and what                                                                                               |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `GET /api/sessions/:id/forms/:formId/publication`              | Owner or editor. Publication state, without its token                                                      |
| `POST /api/sessions/:id/forms/:formId/publish`                 | Owner or editor. Publishes the current draft; the first publication returns the link                       |
| `POST /api/sessions/:id/forms/:formId/unpublish`               | Owner or editor. Closes the form at once and keeps the responses                                           |
| `POST /api/sessions/:id/forms/:formId/rotate`                  | Owner or editor. Replaces the link; the previous one stops working                                         |
| `GET /api/sessions/:id/forms/:formId/responses`                | Owner or editor. 100 responses at a time, with the definitions needed to export them                       |
| `DELETE /api/sessions/:id/forms/:formId/responses/:responseId` | Owner. Deletes one response and its images                                                                 |
| `GET /api/forms/:token`                                        | Anyone with the link, while the form is open. The published definition and the identity that would be sent |
| `POST /api/forms/:token/responses`                             | Anyone with the link. Checks every answer; returns 409 if the publication changed or is full               |

The last two routes also exist under `/api/public/:token/forms/:formId`, for a form listed on a visitor link.

The checks and the insertion share one transaction that locks the publication, so a response cannot slip in after the form closes. A closed, trashed or archived session accepts no response.

Identity comes only from the server's own sign-in. `anonymous` never stores it, `automatic` stores the signed-in account, and `optional` stores it only if the person asks for it. Someone who is not signed in always stays anonymous. The page says which applies before sending.

Anyone who holds a link can send data, so storage is bounded: 5,000 responses and 100 MiB per published form. Deleting responses frees room. One network address can send 1,000 responses in 10 minutes to each server instance, so that a large room behind a single public address can answer at once.

## What visitors receive

A visitor link lists only the public pages and the published forms selected for it. The simple agenda layout lists none. The server never sends a draft or a response to a visitor.

Team pages are absent from the public API, not merely hidden. Viewers and facilitators cannot read responses. Adding a form does not publish it, and restoring a session does not reopen an old link.

## Image answers

An `image` question accepts PNG, JPEG and WebP. The browser takes a file under 5 MB, reduces it to 1,280 pixels at most and encodes it again, which removes the file's metadata. A response holds at most 256 KiB per image and 512 KiB in total. The server checks format, signature, encoding and size again; a program calling the API directly remains responsible for the metadata it sends.

Images are stored in `form_response_images`, apart from the agenda and from the response list, which only contains an opaque reference. `GET /api/sessions/:id/forms/:formId/responses/:responseId/images/:questionId` serves an image to the owner and editors, without caching. No public link gives access to it, and deleting the response deletes its images. An anonymous response stores no account, but a photo can still identify a person: the form says so.

AI summaries receive a marker instead of an image. CSV exports contain `[Image]`, and the response detail shows the picture.

## Related

- [Exports](exports.md): printed pages and form QR codes
- [AI and import](ai-and-import.md): summaries of responses
- Tests: `tests/content.test.ts`, `tests/content-api.test.ts`, `tests/form-images.test.ts`, `tests/public-quotas.test.ts`, on SQLite and PostgreSQL
