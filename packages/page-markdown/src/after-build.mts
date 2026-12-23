import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { type MarkdownSite } from "./site";
import { writeMarkdown } from "./write-markdown";

const app = process.cwd();
const list = pathToFileURL(join(app, process.argv[2] ?? "")).toString();
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The app names its own list, which its `next.config.ts` type-checks.
const { MARKDOWN_SITE } = (await import(list)) as { MARKDOWN_SITE: MarkdownSite };

await writeMarkdown({ app, site: MARKDOWN_SITE });
