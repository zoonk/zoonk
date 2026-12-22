"use client";

import { sendFromBrowser } from "@zoonk/learner-web/lib/api/browser-api";
import { type BuddyKind } from "@zoonk/utils/buddy";

/**
 * A first goal's buddy, saved from the browser before the goal is made: a Server Action would read
 * the start page again and draw its flow afresh, closing what the learner opened since.
 */
export async function saveOnboardingBuddy(buddy: {
  kind: BuddyKind;
  name: string | null;
}): Promise<boolean> {
  const response = await sendFromBrowser({
    body: { buddy: { ...buddy, glasses: "round" } },
    method: "PATCH",
    path: "/v1/me/learning-profile",
  });

  return response?.ok ?? false;
}
