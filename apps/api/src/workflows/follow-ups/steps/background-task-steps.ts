import { sendNewOwnerMail } from "@/lib/brands/new-owner-email";
import { findNewOwnerNews } from "@zoonk/core/brands/team/new-owner-news";
import { updateLessonsShowing } from "@zoonk/core/content-fixes/update-lessons-showing";
import { gradeOwedMockEssay } from "@zoonk/core/exams/mocks/grade-mock-essays";
import { checkMistakePattern } from "@zoonk/core/language/patterns/find-mistake-pattern";
import { checkFactSensitivity } from "@zoonk/core/memory/check-fact-sensitivity";
import { proposeOnboardingMemory } from "@zoonk/core/memory/memory-follow-ups";
import { resolveMistakeCause } from "@zoonk/core/mistakes/resolve-mistake-cause";
import { settleOwedSessionDay } from "@zoonk/core/sessions/settle-owed-session-day";
import {
  askToCancelSecondStorePlus,
  endWebPlusBesideStore,
} from "@zoonk/core/subscriptions/settle-store-plus";
import { type ProposedMemory } from "../../_shared/remember-memory";

export async function gradeMockEssayStep(input: Parameters<typeof gradeOwedMockEssay>[0]) {
  "use step";
  await gradeOwedMockEssay(input);
}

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

export async function tellNewOwnerStep(input: Parameters<typeof findNewOwnerNews>[0]) {
  "use step";

  const news = await findNewOwnerNews(input);

  if (news && (await sendNewOwnerMail(news)) === "refused") {
    throw new Error("A company's new owner wasn't told");
  }
}

export async function settleSessionDayStep(input: Parameters<typeof settleOwedSessionDay>[0]) {
  "use step";
  await settleOwedSessionDay(input);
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
