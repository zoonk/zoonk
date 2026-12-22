"use server";

import { isBotGuest } from "@/lib/bot/is-bot-guest";
import { sentOnboardingMissionsSchema } from "@/lib/onboarding-missions/sent-onboarding-missions";
import { mindMapRequestInputSchema } from "@zoonk/core/mind-maps/own-map-contract";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type MindMapLimit } from "@zoonk/learn/_components/help-limit-notice";
import { type LearnerApiResponse, postAsLearner } from "@zoonk/learner-web/lib/api/learner-api";
import { readRefusedLimit } from "@zoonk/learner-web/lib/api/refused-limit";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export type MakeMindMapOutcome =
  | { id: string; onboardingMissions: OnboardingMissionsView | null; status: "made" }
  | { limit: MindMapLimit; status: "limitReached" }
  | { sourceIds: string[]; status: "materialUnavailable" }
  | { status: "failed" | "signUpRequired" };

const madeSchema = z.object({
  mindMap: z.object({ id: z.string() }),
  onboardingMissions: sentOnboardingMissionsSchema,
});

const unavailableSchema = z.object({
  error: z.object({
    code: z.literal("MATERIAL_UNAVAILABLE"),
    details: z.object({ sourceIds: z.array(z.string()) }),
  }),
});

function readLimitResource(body: unknown): MindMapLimit["resource"] {
  const error = isJsonObject(body) ? body.error : null;
  const details = isJsonObject(error) ? error.details : null;
  const resource = getString(isJsonObject(details) ? details.limit : null, "resource");
  return resource === "aiSpend" || resource === "mindMap" ? resource : undefined;
}

function readOutcome(response: LearnerApiResponse): MakeMindMapOutcome {
  const made = response.ok ? madeSchema.safeParse(response.json).data : null;

  if (made) {
    return { id: made.mindMap.id, onboardingMissions: made.onboardingMissions, status: "made" };
  }

  const unavailable = unavailableSchema.safeParse(response.json).data;

  if (unavailable) {
    return { sourceIds: unavailable.error.details.sourceIds, status: "materialUnavailable" };
  }

  const limit = response.status
    ? readRefusedLimit({ body: response.json, status: response.status })
    : null;

  if (limit?.status === "signUpRequired") {
    return { status: "signUpRequired" };
  }

  if (limit) {
    return {
      limit: { ...limit, resource: readLimitResource(response.json) },
      status: "limitReached",
    };
  }

  return { status: "failed" };
}

/**
 * The maker's send, as the learner (a guest by now): the API reads the words, opens a map someone
 * already made or starts drawing one, and answers with the learner's map to follow. A caller
 * without an account that BotID judges a bot gets the account ask, as a guest past their maps does.
 */
export async function makeMindMapAction(input: unknown): Promise<MakeMindMapOutcome> {
  const parsed = mindMapRequestInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("makeMindMapAction", parsed.error);
    return { status: "failed" };
  }

  if (await isBotGuest()) {
    return { status: "signUpRequired" };
  }

  const response = await postAsLearner({
    body: parsed.data,
    locale: parsed.data.language,
    path: "/v1/mind-maps",
  });

  return readOutcome(response);
}

const retryInputSchema = z.object({ clientKey: uuidSchema(), id: uuidSchema() });

/** A failed map's "Try again": the API sends the learner's stored request again, files and all, behind the same bot check. */
export async function retryMindMapAction(input: unknown): Promise<MakeMindMapOutcome> {
  const parsed = retryInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("retryMindMapAction", parsed.error);
    return { status: "failed" };
  }

  if (await isBotGuest()) {
    return { status: "signUpRequired" };
  }

  const { clientKey, id } = parsed.data;

  const response = await postAsLearner({
    body: { clientKey },
    path: `/v1/mind-maps/${encodeURIComponent(id)}/retry`,
  });

  return readOutcome(response);
}
