import { checkMistakePattern } from "@zoonk/core/language/patterns/find-mistake-pattern";
import { schedulePronunciationReviews } from "@zoonk/core/language/pronunciation/schedule-pronunciation-reviews";
import { voiceSilentAudio } from "@zoonk/core/library/language/silent-audio";
import { checkFactSensitivity } from "@zoonk/core/memory/check-fact-sensitivity";
import {
  type InsightClaim,
  type InsightDay,
  type WrittenInsight,
  claimDailyInsight,
  saveDailyInsight,
  writeDailyInsight,
} from "@zoonk/core/memory/insights/daily-insight";
import {
  proposeOnboardingMemory,
  proposeSessionMemory,
} from "@zoonk/core/memory/memory-follow-ups";
import { resolveMistakeCause } from "@zoonk/core/mistakes/resolve-mistake-cause";
import { settleOwedSessionDay } from "@zoonk/core/sessions/settle-owed-session-day";
import { updateLessonsShowing } from "@zoonk/core/staff/content-fixes/update-lessons-showing";
import {
  askToCancelSecondStorePlus,
  endWebPlusBesideStore,
} from "@zoonk/core/subscriptions/settle-store-plus";
import { type ProposedMemory } from "../../_shared/remember-memory";

export async function resolveMistakeCauseStep(input: Parameters<typeof resolveMistakeCause>[0]) {
  "use step";
  await resolveMistakeCause(input);
}

export async function checkMistakePatternStep(input: { language: string; userId: string }) {
  "use step";
  await checkMistakePattern(input);
}

export async function checkFactSensitivityStep(input: { factId: string; statement: string }) {
  "use step";
  await checkFactSensitivity(input);
}

export async function endWebPlusBesideStoreStep(userId: string) {
  "use step";
  await endWebPlusBesideStore(userId);
}

export async function askToCancelSecondStorePlusStep(
  input: Parameters<typeof askToCancelSecondStorePlus>[0],
) {
  "use step";
  await askToCancelSecondStorePlus(input);
}

export async function settleSessionDayStep(input: Parameters<typeof settleOwedSessionDay>[0]) {
  "use step";
  await settleOwedSessionDay(input);
}

export async function voiceWordStep({ wordId }: { wordId: string }) {
  "use step";
  await voiceSilentAudio({ id: wordId, kind: "word" });
}

export async function updateLessonsShowingStep(input: Parameters<typeof updateLessonsShowing>[0]) {
  "use step";
  await updateLessonsShowing(input);
}

export async function proposeOnboardingMemoryStep(input: {
  goalId: string;
  userId: string;
}): Promise<ProposedMemory | null> {
  "use step";
  return proposeOnboardingMemory(input);
}

export async function proposeSessionMemoryStep(
  input: Parameters<typeof proposeSessionMemory>[0],
): Promise<ProposedMemory | null> {
  "use step";
  return proposeSessionMemory(input);
}

export async function claimDailyInsightStep(day: InsightDay): Promise<InsightClaim | null> {
  "use step";
  return claimDailyInsight(day);
}

export async function writeDailyInsightStep(
  input: Parameters<typeof writeDailyInsight>[0],
): Promise<WrittenInsight | null> {
  "use step";
  return writeDailyInsight(input);
}

export async function saveDailyInsightStep(input: Parameters<typeof saveDailyInsight>[0]) {
  "use step";
  await saveDailyInsight(input);
}

export async function schedulePronunciationReviewsStep(
  input: Parameters<typeof schedulePronunciationReviews>[0],
) {
  "use step";
  await schedulePronunciationReviews(input);
}
