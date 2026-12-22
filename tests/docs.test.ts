import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const pages = globSync([
  "*.md",
  "docs/**/*.md",
  "k8s/**/*.md",
  "loadtest/**/*.md",
  ".github/**/*.md",
]).map(normalize);

const read = (path: string) => readFileSync(path, "utf8");
/** Code samples contain neither links nor headings. */
const withoutCode = (markdown: string) =>
  markdown.replace(/^( *)(```|~~~)[^]*?^\1\2/gm, "");

/** The anchors GitHub gives to the headings of a page. */
function anchors(markdown: string) {
  const seen = new Map<string, number>();
  const result = new Set<string>();
  for (const [, heading] of withoutCode(markdown).matchAll(/^#+ +(.+)$/gm)) {
    const slug = heading
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M} _-]/gu, "")
      .replace(/ /g, "-");
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    result.add(count ? `${slug}-${count}` : slug);
  }
  return result;
}

function links(markdown: string) {
  const text = withoutCode(markdown).replace(/`[^`\n]*`/g, "");
  return [
    ...text.matchAll(/\]\(<?([^)\s>]+)>?(?: "[^"]*")?\)/g),
    ...text.matchAll(/(?:src|href)="([^"]+)"/g),
  ].map((match) => match[1]);
}

test("documentation links lead to existing files and headings", () => {
  assert.ok(pages.includes("README.md") && pages.length > 10);
  const broken: string[] = [];
  for (const page of pages)
    for (const link of links(read(page))) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(link)) continue;
      const [path, anchor] = link.split("#");
      const target = path
        ? normalize(join(dirname(page), decodeURIComponent(path)))
        : page;
      if (!existsSync(target)) broken.push(`${page}: ${link} (no such file)`);
      else if (
        anchor &&
        target.endsWith(".md") &&
        !anchors(read(target)).has(decodeURIComponent(anchor))
      )
        broken.push(`${page}: ${link} (no such heading)`);
    }
  assert.deepEqual(broken, []);
});

test("every guide can be reached from the README or the agent instructions", () => {
  const reached = new Set(["README.md", "AGENTS.md"]);
  for (const page of reached)
    for (const link of links(read(page))) {
      const path = link.split("#")[0];
      if (!path.endsWith(".md") || /^[a-z][a-z0-9+.-]*:/i.test(path)) continue;
      const target = normalize(join(dirname(page), decodeURIComponent(path)));
      if (existsSync(target)) reached.add(target);
    }
  const orphans = pages.filter(
    (page) => page.startsWith("docs") && !reached.has(page),
  );
  assert.deepEqual(orphans, []);
});

test("the README and .env.example present every setting the server reads", () => {
  const config = read("server/config.ts");
  const settings = new Set(
    [...config.matchAll(/\benv\.([A-Z][A-Z0-9_]+)|\benv,\s*"([A-Z0-9_]+)"/g)]
      .map((match) => match[1] ?? match[2])
      // Set by Render itself (docs/render.md), and another name of APP_ORIGIN.
      .filter((name) => name !== "RENDER_EXTERNAL_URL")
      .filter((name) => name !== "PUBLIC_ORIGIN"),
  );
  assert.ok(settings.has("APP_ORIGIN") && settings.has("LOG_RETENTION_DAYS"));
  const missing = [...settings].flatMap((name) => [
    ...(read("README.md").includes(`\`${name}\``)
      ? []
      : [`README.md: ${name}`]),
    ...(new RegExp(`^(?:# )?${name}=`, "m").test(read(".env.example"))
      ? []
      : [`.env.example: ${name}`]),
  ]);
  assert.deepEqual(missing, []);
});
