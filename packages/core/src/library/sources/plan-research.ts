import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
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
import { formatExamName } from "../../exams/exam-name";
import { type ReferenceSyllabusNeed } from "../curriculum/goal-curriculum-inputs";
import { type ExamIdentity } from "../exams/exam-identity";
import { getResearchGoal, toLearnerWords, toResearchPlanInput } from "../exams/exam-learners";
import { type ResearchAnalytics, toPlanAnalytics } from "./research-analytics";

export type ResearchGoal = {
  /** An exam each country runs its own version of, whose country the learner hasn't given yet. */
  awaitingCountry: boolean;
  contentCountry: string | null;
  details: string;
  id: string;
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

type ExamPlanRequest = { analytics: ResearchAnalytics } & (
  | { goal: ResearchGoal }
  | { identity: ExamIdentity }
);

function examPlanInput(input: ExamPlanRequest) {
  const { analytics } = input;

  if ("identity" in input) {
    const { identity } = input;

    return {
      analytics,
      details: JSON.stringify({
        board: identity.board,
        country: identity.country,
        edition: "next",
      }),
      goal: formatExamName(identity),
      serviceTier: chooseServiceTier({ wait: "later" }),
    };
  }

  const { goal } = input;

  return {
    analytics: toPlanAnalytics({ analytics, personal: goal.planPersonal }),
    details: goal.details,
    goal: goal.planGoal,
  };
}

export async function planExamResearch(input: ExamPlanRequest): Promise<ExamResearchPlan> {
  const { data } = await generateExamResearchPlan(examPlanInput(input));
  return data;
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
