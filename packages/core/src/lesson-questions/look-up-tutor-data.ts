import "server-only";
import {
  type GoalTutorLookUpRequest,
  type GoalTutorLookUpResult,
  isLearnerLookUp,
  isPlanLookUp,
} from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { type Goal } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import { findAnsweringQuestion } from "./_utils/answering-question";
import { parseLessonQuestionContextSnapshot } from "./_utils/context-snapshot-schema";
import { lookUpLearnerData } from "./_utils/lookups/learner-lookups";
import { lookUpLesson } from "./_utils/lookups/lesson-lookup";
import { lookUpMistakes } from "./_utils/lookups/mistake-lookup";
import { lookUpMocks } from "./_utils/lookups/mock-lookup";
import { lookUpChallenges } from "./_utils/lookups/plan-lookups";
import { lookUpNoticeTopics, lookUpSubjectProgress } from "./_utils/lookups/syllabus-lookups";
import { type LinkScope } from "./_utils/plan-day-context";

type Lookup = { area: string | null; goal: Goal; query: string | null };

type AskedQuestion = NonNullable<Awaited<ReturnType<typeof findAnsweringQuestion>>>["question"];

function readLinkScope({ contextSnapshot }: AskedQuestion): LinkScope {
  const snapshot = parseLessonQuestionContextSnapshot(contextSnapshot);

  return {
    activeGoal: snapshot !== null && "selectedGoal" in snapshot && snapshot.selectedGoal === true,
  };
}

async function lookUp({
  question,
  what,
  ...lookup
}: Lookup & Pick<GoalTutorLookUpRequest, "what"> & { question: AskedQuestion }) {
  if (isPlanLookUp(what)) {
    return lookUpChallenges(lookup.goal);
  }

  if (isLearnerLookUp(what)) {
    return lookUpLearnerData({ ...lookup, linkScope: readLinkScope(question), what });
  }

  switch (what) {
    case "noticeTopics":
      return lookUpNoticeTopics(lookup);
    case "subjectProgress":
      return lookUpSubjectProgress(lookup);
    case "mocks":
      return lookUpMocks(lookup.goal);
    case "lesson":
      return lookUpLesson(lookup);
    case "mistakes":
      return lookUpMistakes(lookup);
    default:
      return what satisfies never;
  }
}

function toWords(text: string | null): string | null {
  return text?.trim() || null;
}

/** Read-only model context, never screen output; only the currently claimed answer may look up its own question's saved goal. */
export async function lookUpTutorData({
  area,
  query,
  questionId,
  revision,
  what,
}: GoalTutorLookUpRequest & { questionId: string; revision: number }): Promise<
  GoalTutorLookUpResult | { status: "unauthorized" }
> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  const asked = isUuid(questionId)
    ? await findAnsweringQuestion({ learner, questionId, revision })
    : null;

  if (!asked) {
    return { status: "notFound", what };
  }

  return lookUp({
    area: toWords(area),
    goal: asked.goal,
    query: toWords(query),
    question: asked.question,
    what,
  });
}
