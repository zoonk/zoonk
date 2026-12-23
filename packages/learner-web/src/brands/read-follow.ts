"use client";

import { safeAsync } from "@zoonk/utils/error";
import { z } from "zod";
import { getFromBrowser } from "../lib/api/browser-api";

const followSchema = z.object({ following: z.boolean(), needsAgreement: z.boolean() });

/** Null when it couldn't be read; a press then finds out by itself. */
export async function readFollow(brandId: string): Promise<z.infer<typeof followSchema> | null> {
  const response = await getFromBrowser(`/v1/me/brands/${brandId}/follow`);

  if (!response?.ok) {
    return null;
  }

  const { data } = await safeAsync<unknown>(() => response.json());
  return followSchema.safeParse(data).data ?? null;
}
