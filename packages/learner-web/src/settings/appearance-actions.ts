"use server";

import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import { learningProfileUpdateSchema } from "@zoonk/core/profile/learning-profile-contract";
import { updateLearningProfile } from "@zoonk/core/profile/update-learning-profile";
import { type AppearanceBuddy } from "@zoonk/learn/appearance/appearance-screen";
import { type BuddyGlasses } from "@zoonk/utils/buddy";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { readLearnerSummary } from "../lib/learner/read-learner-summary";
import { logRefusedInput } from "../lib/refused-input";

async function saveProfile(input: unknown): Promise<boolean> {
  const parsed = learningProfileUpdateSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("saveProfile", parsed.error);
    return false;
  }

  const result = await updateLearningProfile(parsed.data);
  return result.status === "updated";
}

export async function saveBuddyAction(buddy: Unchecked<AppearanceBuddy>): Promise<boolean> {
  return saveProfile({ buddy });
}

export async function wearBuddyGlassesAction(
  buddyGlasses: Unchecked<BuddyGlasses>,
): Promise<boolean> {
  return saveProfile({ buddyGlasses });
}

export async function setSoundsEnabledAction(soundsEnabled: Unchecked<boolean>): Promise<boolean> {
  return saveProfile({ soundsEnabled });
}

export async function setLeftHandedAction(leftHanded: Unchecked<boolean>): Promise<boolean> {
  return saveProfile({ leftHanded });
}

export async function setHomeCountryAction(homeCountry: unknown): Promise<boolean> {
  return saveProfile({ homeCountry });
}

export async function applyHomeCountryAction(homeCountry: unknown): Promise<LearnerSummary | null> {
  return (await saveProfile({ homeCountry })) ? readLearnerSummary() : null;
}
