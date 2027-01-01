import { type ExamResearchPlan } from "@zoonk/ai/tasks/research/research-plan";
import { type ExamIdentity } from "@zoonk/core/library/exams/exam-identity";
import {
  type ResearchAnalytics,
  toPlanAnalytics,
} from "@zoonk/core/library/sources/research-analytics";
import { normalizeIdentityText } from "@zoonk/utils/identity-key";
import { lookUpExamDays } from "./exam-days";
import { findAndStoreSources } from "./research-sources";
import { lookUpChoiceOptionsStep } from "./steps/choice-options-step";
import { planSharedExamSearchStep } from "./steps/plan-research-step";
import { lookUpSubjectQuestionsStep } from "./steps/subject-questions-step";
import { lookUpTopicFrequencyStep } from "./steps/topic-frequency-step";

/** One run reads a job, phase or paper of an exam at a time, whoever asked for it; the others wait for its reading. */
export function getSharedExamToken({
  examId,
  language,
  role,
}: Pick<ExamIdentity, "examId" | "language" | "role">): string {
  return `research:${examId}:${language}:${normalizeIdentityText(role ?? "")}`;
}

/** An edition's year and number ("47º Exame", "1º semestre de 2026"), never the words around them. */
const EDITION_NUMBERS = /\b\d{1,4}(?:[./]\d{1,4})?\b/gu;

export async function findSharedExamSources({
  analytics,
  identity,
  noticeUrl,
  personalPlan = false,
  plan,
}: {
  analytics: ResearchAnalytics;
  identity: ExamIdentity;
  noticeUrl?: string | null;
  personalPlan?: boolean;
  plan: Pick<ExamResearchPlan, "edition">;
}) {
  const search = await planSharedExamSearchStep({
    analytics: toPlanAnalytics({ analytics, personal: personalPlan }),
    edition: plan.edition?.match(EDITION_NUMBERS)?.join(" ") ?? null,
    identity,
    wait: "learner",
  });

  return findAndStoreSources({
    analytics,
    noticeUrl,
    personalPlan,
    plan: search,
    requireOfficial: true,
    topic: "exam",
  });
}

/** What the notice leaves out and the exam's own past papers or organizer say, for everyone. */
export function lookUpSharedExamFacts({
  analytics,
  examBlueprintId,
  exceptGoalId = null,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
  exceptGoalId?: string | null;
}): Promise<unknown>[] {
  return [
    lookUpChoiceOptionsStep({ analytics, examBlueprintId }),
    lookUpExamDays({ analytics, examBlueprintId, exceptGoalId, weekly: false }),
    lookUpSubjectQuestionsStep({ analytics, examBlueprintId }),
    lookUpTopicFrequencyStep({ analytics, examBlueprintId }),
  ];
}
