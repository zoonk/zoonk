import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cacheLife } from "next/cache";
import { type DocSlug } from "./slugs";

/**
 * The files under `public/docs` are served as they are too, so an AI reads what a person does. They change only
 * with a release, and every page of them is built with it.
 */
export async function readDoc(slug: DocSlug): Promise<string> {
  "use cache";
  cacheLife("max");

  return readFile(join(process.cwd(), "public/docs", `${slug}.md`), "utf8");
}
