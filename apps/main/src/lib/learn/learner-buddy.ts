import "server-only";
import { getStudyTimeZone } from "@/lib/learner/learner-clock";
import { DEFAULT_BUDDY } from "@zoonk/core/profile/default-buddy";
import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { getBeltLevel } from "@zoonk/core/progress/get-belt-level";
import { getEnergyLevel } from "@zoonk/core/progress/get-energy-level";
import { getStudiedToday } from "@zoonk/core/progress/get-studied-today";

export async function getLearnerBuddy() {
  const zone = getStudyTimeZone();

  const [profile, belt, energy, studiedToday] = await Promise.all([
    getLearningProfile(),
    getBeltLevel(),
    zone.then(getEnergyLevel),
    zone.then(getStudiedToday),
  ]);

  const buddy = profile?.buddy ?? DEFAULT_BUDDY;

  return {
    beltColor: belt?.color ?? "white",
    energy: energy?.currentEnergy ?? null,
    ...buddy,
    studiedToday,
  };
}

export type LearnerBuddy = Awaited<ReturnType<typeof getLearnerBuddy>>;
