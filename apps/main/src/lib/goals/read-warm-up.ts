"use client";

import { getFromBrowser } from "@/lib/api/browser-api";
import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import { httpStatus } from "@zoonk/utils/http-status";

const HTTP_UNAUTHORIZED = 401;

export async function readWarmUp(warmUpId: string): Promise<WarmUpDeck | null> {
  // The deck's check loads with the deck, so the screens before it don't carry it.
  const [response, { warmUpDeckSchema }] = await Promise.all([
    getFromBrowser(`/v1/warm-ups/${encodeURIComponent(warmUpId)}`),
    import("@zoonk/core/library/warm-ups/warm-up-contract"),
  ]);

  if (response?.status === HTTP_UNAUTHORIZED || response?.status === httpStatus.notFound) {
    return null;
  }

  if (!response?.ok) {
    throw new Error(`Couldn't read warm-up ${warmUpId}: ${response?.status ?? "no response"}`);
  }

  const body: unknown = await response.json();
  return warmUpDeckSchema.parse(body);
}
