import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { join } from "node:path";

/** Every page of a company's site, so a new one is covered the day it's added. */
export const routes = readdirSync(join(process.cwd(), "src/app/[host]/[lang]"), {
  encoding: "utf8",
  recursive: true,
})
  .filter((file) => file.endsWith("page.tsx"))
  .map((file) =>
    file
      .split("/")
      .filter((part) => !(part.startsWith("(") || part === "page.tsx"))
      .join("/"),
  );

export function fill(route: string, ids: Record<string, string | undefined>) {
  return route.replaceAll(
    /\[(?<key>[^/]+?)\]/gu,
    (_match, key: string) => ids[key] ?? randomUUID(),
  );
}
