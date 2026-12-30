"use client";

import { safeAsync } from "@zoonk/utils/error";
import { z } from "zod";
import { getFromBrowser } from "../lib/api/browser-api";

const knownSchema = z.object({ lineIds: z.array(z.string()) });

/** The ids of the job's lines this person already has. Null when they couldn't be read. */
export async function readKnownLines(openingId: string): Promise<string[] | null> {
  const response = await getFromBrowser(`/v1/me/openings/${openingId}/known-lines`);

  const { data } = await safeAsync<unknown>(async () => (response?.ok ? response.json() : null));

  return knownSchema.safeParse(data).data?.lineIds ?? null;
}
