import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { compile } from "tailwindcss";

/** The app's own colors and type, so a drawing is laid out with what learners see around it. */
const UI_STYLES_DIR = join(process.cwd(), "../../packages/ui/src/styles");
const TAILWIND_DIR = join(process.cwd(), "../../packages/core/node_modules/tailwindcss");

const SOURCE = `@import "./globals.css";
:root { --font-geist-sans: "Geist"; --font-geist-mono: "Geist Mono"; --text-xs: 13px; }`;

const PAGE_CLASSES = [
  "bg-background",
  "bg-muted/50",
  "rounded-2xl",
  "text-foreground",
  "text-muted-foreground",
  "text-xs",
];

/** Nothing on this page moves, so what only animates is left out. */
const ANIMATIONS = "tw-animate-css";

async function loadStylesheet(id: string, base: string) {
  if (id === ANIMATIONS) {
    return { base, content: "", path: id };
  }

  const path = id.startsWith("tailwindcss")
    ? join(TAILWIND_DIR, id === "tailwindcss" ? "index.css" : id.slice("tailwindcss/".length))
    : join(base, id);

  return { base: join(path, ".."), content: await readFile(path, "utf8"), path };
}

let compiled: ReturnType<typeof compile> | null = null;

const NAMED: Partial<Record<string, string>> = {
  "&amp;": "&",
  "&gt;": ">",
  "&lt;": "<",
  "&quot;": '"',
};

function classesIn(markup: string): string[] {
  return [...markup.matchAll(/class="(?<classes>[^"]*)"/gu)].flatMap(({ groups }) =>
    (groups?.classes ?? "")
      .replaceAll(/&(?:amp|gt|lt|quot);/gu, (name) => NAMED[name] ?? name)
      .split(/\s+/u)
      .filter(Boolean),
  );
}

/** The styles of every class these pictures use. */
export async function stylesFor(markups: readonly string[]): Promise<string> {
  compiled ??= compile(SOURCE, { base: UI_STYLES_DIR, loadStylesheet });
  const styles = await compiled;

  return styles.build([
    ...new Set([...PAGE_CLASSES, ...markups.flatMap((markup) => classesIn(markup))]),
  ]);
}
