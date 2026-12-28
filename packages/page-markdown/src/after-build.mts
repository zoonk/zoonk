import { fork } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { type MarkdownSite } from "./site";
import { emptyMarkdownFolder, writeMarkdown } from "./write-markdown";

const app = process.cwd();
const [script = "", list = "", language] = process.argv.slice(1);
const listUrl = pathToFileURL(join(app, list)).toString();
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The app names its own list, which its `next.config.ts` type-checks.
const { MARKDOWN_SITE: site } = (await import(listUrl)) as { MARKDOWN_SITE: MarkdownSite };

async function writeInOwnProcess(locale: string): Promise<void> {
  const child = fork(script, [list, locale]);
  await once(child, "exit");

  if (child.exitCode !== 0) {
    throw new Error(`The Markdown in "${locale}" wasn't written.`);
  }
}

async function writeEveryLanguage(): Promise<void> {
  const [first, ...others] = site.locales ?? [];
  await emptyMarkdownFolder(app);

  await Promise.all([
    writeMarkdown({ app, locale: first, site }),
    ...others.map((locale) => writeInOwnProcess(locale)),
  ]);

  process.stdout.write("Wrote the public pages as Markdown for AI agents.\n");
}

if (language) {
  await writeMarkdown({ app, locale: language, site });
} else {
  await writeEveryLanguage();
}
