import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readRunProgress } from "../follow-ups/read-run-progress";

export const mapRunSchema = z.object({
  id: uuidSchema(),
  kind: z.enum(["chapter", "request", "standalone"]),
  releaseEnded: z.boolean().optional(),
  runId: z.string().nullable(),
});

export type MapRun = z.infer<typeof mapRunSchema>;

type Reader = (map: MapRun) => Promise<string | null>;

declare global {
  var zoonkMapRunReader: Reader | undefined;
}

export function registerMapRunReader(reader: Reader): void {
  globalThis.zoonkMapRunReader = reader;
}

async function readFromApi(map: MapRun): Promise<string | null> {
  return z
    .string()
    .nullable()
    .parse(await readRunProgress("mind-map-run", map));
}

export function findMapRun(map: MapRun) {
  const read = globalThis.zoonkMapRunReader ?? readFromApi;
  return read(map);
}

/** Null means the run ended. An unreadable run stays on its way, so nobody pays to replace it. */
export async function readMapRun(map: MapRun): Promise<string | null | undefined> {
  const { data, error } = await safeAsync(() => findMapRun(map));

  if (error) {
    logWarning("Couldn't read the workflow drawing a mind map.", error);
    return undefined;
  }

  return data;
}
