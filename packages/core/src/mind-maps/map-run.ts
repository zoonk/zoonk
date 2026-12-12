import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { API_URL } from "@zoonk/utils/url";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { FOLLOW_UP_SECRET_HEADER } from "../follow-ups/follow-up-contract";
import { getApiDeploymentHeaders } from "../security/api-deployment";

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
  const secret = process.env.APP_FOLLOW_UP_SECRET;

  if (!secret) {
    throw new Error("Missing APP_FOLLOW_UP_SECRET for map progress");
  }

  const response = await fetch(`${API_URL}/internal/mind-map-run`, {
    body: JSON.stringify(map),
    cache: "no-store",
    headers: {
      ...(await getApiDeploymentHeaders()),
      "Content-Type": "application/json",
      [FOLLOW_UP_SECRET_HEADER]: secret,
    },
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`Map progress returned ${response.status}`);
  }

  return z
    .string()
    .nullable()
    .parse(await response.json());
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
