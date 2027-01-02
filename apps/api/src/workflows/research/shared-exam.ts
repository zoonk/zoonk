import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type ExamResearchPlan } from "@zoonk/ai/tasks/research/research-plan";
import { type ExamIdentity } from "@zoonk/core/library/exams/exam-identity";
import {
  type ResearchAnalytics,
  toPlanAnalytics,
} from "@zoonk/core/library/sources/research-analytics";
import { normalizeIdentityText } from "@zoonk/utils/identity-key";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { lookUpExamDays } from "./exam-days";
import { findAndStoreSources } from "./research-sources";
import { lookUpChoiceOptionsStep } from "./steps/choice-options-step";
import { keepNoticeSourcesStep } from "./steps/keep-notice-sources-step";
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

/** The notice of the exam's job and what's read with it, never another job's notice the search found too. */
export async function findNoticeSources({
  background,
  identity,
  ...search
}: {
  analytics: ResearchAnalytics;
  background: boolean;
  identity: ExamIdentity;
  noticeUrl?: string | null;
  personalPlan?: boolean;
  plan: ExamResearchPlan;
  serviceTier?: ServiceTier;
}) {
  const found = await findAndStoreSources({ ...search, requireOfficial: true, topic: "exam" });
  const { analytics } = search;
  const { sourceIds } = found;

  // A learner's research has no later check to try again, so they're asked for the notice, as when
  // none is found.
  const kept = await keepNoticeSourcesStep({ analytics, background, identity, sourceIds }).catch(
    async (error: unknown) => {
      if (background) {
        throw error;
      }

      await reportFromWorkflow("Telling an exam's notice from another job's failed", { error });
      return [];
    },
  );

  return { ...found, sourceIds: kept };
}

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

  return findNoticeSources({
    analytics,
    background: false,
    identity,
    noticeUrl,
    personalPlan,
    plan: search,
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
