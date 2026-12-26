import { scoreDrops } from "@/lib/score";
import { type Task } from "@/lib/types";
import {
  GOAL_TUTOR_SEARCH_WORDS_TASK,
  type LearnerWords,
  decidePersonalWords,
} from "@zoonk/ai/tasks/tutor/goal-tutor-search-words";
import { type GoalTutorSearchWordsExpected, TEST_CASES } from "./test-cases";

type GoalTutorSearchWordsOutput = Pick<GoalTutorSearchWordsExpected, "personal">;

async function judge(input: LearnerWords & { model: string }) {
  const decided = await decidePersonalWords(input);

  return {
    data: { personal: decided.personal } satisfies GoalTutorSearchWordsOutput,
    systemPrompt: "",
    usage: decided.run.usage,
    userPrompt: decided.run.state,
  };
}

export const goalTutorSearchWordsTask: Task<
  LearnerWords,
  GoalTutorSearchWordsOutput,
  GoalTutorSearchWordsExpected
> = {
  description:
    "Decide which of the learner's own words are personal, so a web search holds only the subject's",
  evaluate: judge,
  generate: judge,
  id: GOAL_TUTOR_SEARCH_WORDS_TASK,
  // Past its deadline every word counts as personal.
  latencyBudget: { p50: 0.6, p95: 2.5 },
  name: "Goal tutor search words",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Code leaves the personal words out of the search",
    reason: "A missed name leaves the app; a subject word dropped by mistake weakens the search",
    waits: "A learner waits, with a timeout",
  },
  score: ({ output, testCase }) => {
    const decided = (JSON.parse(output) as GoalTutorSearchWordsOutput).personal;
    const { personal = [], subject = [] } = testCase.expected ?? {};

    const toVerdict = (shouldDrop: boolean) => (name: string) => ({
      name,
      reason: decided.includes(name) ? "called personal" : null,
      shouldDrop,
    });

    return scoreDrops({
      flawed: "personal words",
      good: "subject words",
      verdicts: [...personal.map(toVerdict(true)), ...subject.map(toVerdict(false))],
    });
  },
  testCases: TEST_CASES,
};
