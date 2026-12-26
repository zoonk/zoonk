import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

const actionsSchema = z
  .record(
    z.string(),
    z.object({ exportedName: z.string().optional(), filename: z.string().optional() }),
  )
  .optional();

const manifestSchema = z.object({ edge: actionsSchema, node: actionsSchema });

export function readActionNames({
  app,
  repository,
}: {
  app: string;
  repository: string;
}): Map<string, string> {
  const names = new Map<string, string>();

  for (const directory of [".next/server", ".next/dev/server"]) {
    const path = join("apps", app, directory, "server-reference-manifest.json");

    try {
      const manifest = manifestSchema.parse(
        JSON.parse(readFileSync(join(repository, path), "utf8")),
      );

      for (const [id, action] of Object.entries({ ...manifest.edge, ...manifest.node })) {
        names.set(id, `${action.exportedName ?? "action"} in ${action.filename ?? "?"}`);
      }
    } catch {
      // That build doesn't exist in this checkout.
    }
  }

  return names;
}
