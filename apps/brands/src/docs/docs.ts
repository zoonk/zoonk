import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cacheLife } from "next/cache";
import { DOC_SLUGS, type DocSlug } from "./slugs";

/** The files under `public/docs` are served as they are too, so an AI reads what a person does. */
export async function readDoc(slug: DocSlug): Promise<string> {
  "use cache";
  cacheLife("max");

  return readFile(join(process.cwd(), "public/docs", `${slug}.md`), "utf8");
}

export function findDocSlug(path: readonly string[] | undefined): DocSlug | null {
  const asked = path?.join("/") ?? "index";

  return (
    DOC_SLUGS.find((slug) => slug === asked && (path !== undefined || slug === "index")) ?? null
  );
}
