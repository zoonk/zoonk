import { type Goal, db } from "@zoonk/db";
import "server-only";
import { findInstrumentChoice } from "../../../goals/match-instrument";
import { type OnboardingView } from "../onboarding-contract";

export async function readGoalInstrument({
  kind,
  language,
  primaryCourseId,
}: Pick<Goal, "kind" | "language" | "primaryCourseId">): Promise<OnboardingView["instrument"]> {
  if (kind !== "learn" || !primaryCourseId) {
    return null;
  }

  const course = await db.query.courses.findFirst({
    columns: { instrument: true },
    where: { id: primaryCourseId },
  });

  return findInstrumentChoice({ id: course?.instrument ?? null, language });
}
