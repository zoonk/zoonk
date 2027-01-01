import "server-only";
import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type ChangingFactsTopic,
  detectChangingFacts,
} from "@zoonk/ai/tasks/research/changing-facts";
import {
  type ExamResearchPlan,
  generateExamResearchPlan,
} from "@zoonk/ai/tasks/research/research-plan";
import {
  type SourceResearchPlan,
  type SourceResearchTopic,
  generateSourceResearchPlan,
} from "@zoonk/ai/tasks/research/source-research-plan";
import { type GoalKind } from "@zoonk/db";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { formatExamName } from "../../exams/exam-name";
import { type GoalClarification } from "../../goals/goal-clarifications";
import { type ReferenceSyllabusNeed } from "../curriculum/goal-curriculum-inputs";
import { type ExamIdentity } from "../exams/exam-identity";
import { getResearchGoal, toLearnerWords, toResearchPlanInput } from "../exams/research-goal";
import { type ResearchAnalytics, toPlanAnalytics } from "./research-analytics";

export type ResearchGoal = {
  /** The learner hasn't said yet which exam it is: whose country's, or which of its jobs, phases or papers. */
  awaitingIdentity: boolean;
  /** What onboarding asked about the learner's words, and their answers. */
  clarifications: GoalClarification[];
  contentCountry: string | null;
  details: string;
  /** The notice the goal reads now, such as the one onboarding found. */
  examBlueprintId: string | null;
  /** The exam it's known to be for, such as its page's, even before a notice was read for its job. */
  examId: string | null;
  id: string;
  /** The job the exam is looked for, in the learner's words. */
  job: string | null;
  kind: GoalKind;
  language: string;
  planGoal: string;
  planPersonal: boolean;
  prompt: string;
  referenceSyllabi: ReferenceSyllabusNeed;
  title: string;
  uploadIds: string[];
  userId: string;
};

export async function loadResearchGoal(goalId: string): Promise<ResearchGoal | null> {
  const goal = await getResearchGoal(goalId);

  if (!goal) {
    return null;
  }

  const plan = toResearchPlanInput(goal);

  return { ...goal, details: plan.details, planGoal: plan.goal, planPersonal: plan.personal };
}

/** Names the exam a goal is about. Its domains and queries never drive a search others read. */
export async function planExamResearch({
  analytics,
  goal,
}: {
  analytics: ResearchAnalytics;
  goal: ResearchGoal;
}): Promise<ExamResearchPlan> {
  const { data } = await generateExamResearchPlan({
    analytics: toPlanAnalytics({ analytics, personal: goal.planPersonal }),
    details: goal.details,
    goal: goal.planGoal,
  });

  return data;
}

/** Names the exam staff ask a page for. As for a goal, its domains and queries drive no search. */
export async function planRequestedExam({
  analytics,
  country,
  language,
  name,
}: {
  analytics: ResearchAnalytics;
  country: string;
  language: string;
  name: string;
}): Promise<ExamResearchPlan> {
  const { data } = await generateExamResearchPlan({
    analytics,
    details: JSON.stringify({ country, language }),
    goal: name,
  });

  return country === ANY_COUNTRY ? data : { ...data, country };
}

/**
 * The search for a notice every learner of the exam reads, planned from the exam's shared identity
 * so no learner's words choose the sites it trusts.
 */
export async function planSharedExamSearch({
  analytics,
  edition,
  identity,
  wait,
}: {
  analytics: ResearchAnalytics;
  edition: string | null;
  identity: ExamIdentity;
  wait: CallWait;
}): Promise<ExamResearchPlan> {
  const { board, country, language } = identity;

  const { data } = await generateExamResearchPlan({
    analytics,
    details: JSON.stringify({ board, country, edition }),
    goal: formatExamName(identity),
    serviceTier: chooseServiceTier({ wait }),
  });

  return { ...data, country, language };
}

export async function planSourceResearch({
  analytics,
  goal,
  topic,
}: {
  analytics: ResearchAnalytics;
  goal: ResearchGoal;
  topic: SourceResearchTopic;
}): Promise<SourceResearchPlan> {
  // A product plan returns only search hints, which are never saved, and the release a learner names
  // can be missing from the goal's short title, so it reads what they typed.
  const ownWords = topic === "product";

  const { data } = await generateSourceResearchPlan({
    analytics: toPlanAnalytics({ analytics, personal: goal.planPersonal || ownWords }),
    details: goal.details,
    goal: ownWords ? toLearnerWords(goal) : goal.planGoal,
    topic,
  });

  return data;
}

/** As `planSharedExamSearch`, for a law, product or syllabus whose pages every learner may read. */
export async function planSharedSourceSearch({
  analytics,
  country,
  language,
  name,
  topic,
}: {
  analytics: ResearchAnalytics;
  country: string;
  language: string;
  name: string;
  topic: SourceResearchTopic;
}): Promise<SourceResearchPlan> {
  const { data } = await generateSourceResearchPlan({
    analytics,
    details: JSON.stringify({ country, language }),
    goal: name,
    topic,
  });

  return { ...data, country, language, name };
}

export async function classifyChangingFacts({
  goal,
}: {
  goal: ResearchGoal;
}): Promise<ChangingFactsTopic> {
  if (goal.kind === "exam") {
    return "exam";
  }

  if (goal.kind === "language") {
    return "none";
  }

  return detectChangingFacts({
    analytics: { contentScope: "personal", distinctId: goal.userId, goalId: goal.id },
    goal: toLearnerWords(goal),
  });
}
