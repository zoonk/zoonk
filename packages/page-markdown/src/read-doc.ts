import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cacheLife } from "next/cache";

/**
 * A page of a site's guide. The files under `public/docs` are served as they are too, so an AI reads what a person
 * does, and they change only with a release.
 */
export async function readDoc(slug: string): Promise<string> {
  "use cache";
  cacheLife("max");

  return readFile(join(process.cwd(), "public/docs", `${slug}.md`), "utf8");
}
