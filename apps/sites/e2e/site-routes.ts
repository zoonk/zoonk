import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { join } from "node:path";

/** Every page of the company sites' app, as `today` or `dashboard/jobs/[jobId]`. */
export const siteRoutes = readdirSync(join(process.cwd(), "src/app/[host]/[lang]"), {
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

/** An id nobody has stands for one the walk has no record for. */
export function fillRoute(route: string, ids: Record<string, string | undefined>) {
  return route.replaceAll(
    /\[(?<key>[^/]+?)\]/gu,
    (_match, key: string) => ids[key] ?? randomUUID(),
  );
}
