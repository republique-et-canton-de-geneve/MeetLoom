# Rich text and preparation

Descriptions, column fields and page sections accept formatted text. This page describes how that text is stored, and how tasks and materials are gathered from it.

## Format

The editor uses the free [Tiptap / ProseMirror](https://tiptap.dev/docs/editor/getting-started/overview) extensions: bold, italic, underline, bulleted and numbered lists, nested tasks, links, color and highlighting. It needs no Tiptap subscription or remote service. Only the active cell mounts an editor, which keeps large agendas responsive.

A formatted value is `meetloom:richtext:v1:` followed by a JSON document. Plain text from older agendas remains valid. `shared/richtext.ts` accepts only known nodes and attributes, up to 30,000 characters, 24 levels and 2,000 nodes. Links allow `http`, `https` and `mailto`, without credentials; type the address and press Enter to apply it. Colors are simple HEX values.

React components render each node through the [Tiptap static renderer](https://tiptap.dev/docs/editor/api/utilities/static-renderer), so HTML typed by a user is never executed. An invalid document is shown as plain text.

## Reuse

- `RichTextEditor` edits a value: `value`, `onChange`, `disabled`, `ariaLabel`, `placeholder`, `compact` and an optional limit.
- `RichText` displays a value. The visitor page and the printed agenda use it, after the server has removed the columns the reader may not see.
- `richTextToPlain` gives plain text to CSV, PowerPoint and AI. CSV cells that look like formulas are neutralized after this conversion.
- The Word export reads the document structure, and JSON files keep the complete format. See [exports](exports.md).

## Tasks and materials

`Column.kind` separates text, tasks and materials. The ready-made columns (goals, instructions, background, materials, tasks) are internal and hidden from the table when they are created; the block details still show them.

The tasks panel gathers the checklists of the day, groups and rooms included, and filters them (all, to do, completed). Checking a box sends its position and the exact source text: if someone changed the text meanwhile, the stale check is refused instead of ticking another task. The materials panel gathers the lines of `materials` columns, in agenda or alphabetical order.

Adding an item from a panel creates an internal column of that kind, or reuses one. An existing public column is never reused silently. Imports keep the kind and force the column to the team audience. A checklist never gives anyone an extra read permission. Mentions and their notifications are described in [discussions and notifications](team-comments.md).

## Related

Tests cover HTML escaping, unsafe links, structure and size limits, nested lists, stale checks, private column creation, imports and CSV: `tests/richtext.test.ts`, `tests/preparation.test.ts`.
