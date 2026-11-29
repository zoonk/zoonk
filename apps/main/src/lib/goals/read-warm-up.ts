"use client";

import { getFromBrowser } from "@/lib/api/browser-api";
import { HTTP_NOT_FOUND } from "@/lib/api/http-status";
import { type WarmUpDeck, warmUpDeckSchema } from "@zoonk/core/library/warm-ups/warm-up-contract";

const HTTP_UNAUTHORIZED = 401;

export async function readWarmUp(warmUpId: string): Promise<WarmUpDeck | null> {
  const response = await getFromBrowser(`/v1/warm-ups/${encodeURIComponent(warmUpId)}`);

  if (response?.status === HTTP_UNAUTHORIZED || response?.status === HTTP_NOT_FOUND) {
    return null;
  }

  if (!response?.ok) {
    throw new Error(`Couldn't read warm-up ${warmUpId}: ${response?.status ?? "no response"}`);
  }

  const body: unknown = await response.json();
  return warmUpDeckSchema.parse(body);
}
