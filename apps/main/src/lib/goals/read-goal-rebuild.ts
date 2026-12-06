"use client";

import { getFromBrowser } from "@/lib/api/browser-api";
import { goalAudienceSchema } from "@zoonk/core/goals/audience-contract";
import {
  type GoalContentCountry,
  goalContentCountrySchema,
} from "@zoonk/core/goals/country-contract";
import { z } from "zod";

const goalRebuildSchema = z.object({
  audience: goalAudienceSchema.pick({ rebuild: true }).nullish(),
  contentCountry: goalContentCountrySchema.pick({ rebuild: true }).nullable(),
});

/** The goal's own rebuild state, the one Apple and Android follow. Throws when it can't be read. */
export async function readGoalRebuild(goalId: string): Promise<GoalContentCountry["rebuild"]> {
  const response = await getFromBrowser(`/v1/goals/${encodeURIComponent(goalId)}`);

  if (!response?.ok) {
    throw new Error(`Couldn't read goal ${goalId}: ${response?.status ?? "no response"}`);
  }

  const body: unknown = await response.json();
  const { audience, contentCountry } = goalRebuildSchema.parse(body);
  return contentCountry?.rebuild ?? audience?.rebuild ?? "none";
}
