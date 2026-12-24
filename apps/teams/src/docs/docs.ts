import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type DocSlug } from "./slugs";

/** The files under `public/docs` are served as they are too, so an AI reads what a person does. */
export function readDoc(slug: DocSlug): Promise<string> {
  return readFile(join(process.cwd(), "public/docs", `${slug}.md`), "utf8");
}
