import { LEARNER_INSTRUCTIONS } from "@/lib/comparisons/learner-instructions";
import { type CodeCheckResult, type Task } from "@/lib/types";
import {
  type PracticeReview,
  type ReviewPracticeParams,
  reviewPractice,
} from "@zoonk/ai/tasks/practice/review-practice";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { type ExpectedReview, TEST_CASES } from "./test-cases";

const MAX_TIP_WORDS = 20;

const JUDGES_THE_PERSON =
  /\b(?:confiden(?:t|ce)|empathy|tone|accent|great job|well done|confian(?:ça|te)|empatia|tom de voz|sotaque|parabéns)\b|!/iu;

function checkReview({
  expected,
  output,
}: {
  expected: ExpectedReview | undefined;
  output: PracticeReview;
}): CodeCheckResult {
  const text = [output.title, output.note, output.tryThis].join("\n");
  const missesMoment = Boolean(expected?.moments && !expected.moments.includes(output.moment));
  const right = expected?.lessons;

  const missesLesson =
    right !== undefined &&
    (output.lessons.length !== right.length || right.some((id) => !output.lessons.includes(id)));

  const checks: readonly (readonly [boolean, string])[] = [
    [output.note === null, "No usable note: it quoted what nobody said, or picked no offered line"],
    [missesMoment, `Picked line ${output.moment}`],
    [missesLesson, `Picked lessons ${output.lessons.join(", ") || "none"}`],
    [output.tryThis.split(/\s+/u).length > MAX_TIP_WORDS, "More than one thing to try"],
    [JUDGES_THE_PERSON.test(text), "Judges or praises the person"],
  ];

  const problems = checks.filter(([found]) => found).map(([, problem]) => problem);
  return { passed: checks.length - problems.length, problems, total: checks.length };
}

export const reviewPracticeTask: Task<ReviewPracticeParams, PracticeReview, ExpectedReview> = {
  codeChecks: ({ output, testCase }) =>
    checkReview({ expected: testCase.expected, output: JSON.parse(output) as PracticeReview }),
  criteria: [
    {
      expectations:
        "The line picked is the one that decided the most, and the note says what the other person had just shown and what the line did with it. All of it is in the conversation. Notice a note that explains something nobody said, or one that would fit any conversation.",
      id: "moment",
      label: "The right moment",
    },
    {
      expectations:
        "One thing somebody could do in their next real conversation, about this moment and useful beyond it. Notice two things in one, a feeling or an attitude, and advice the conversation already followed.",
      id: "tryThis",
      label: "One thing to try",
    },
    PLAIN_LANGUAGE_CRITERION,
    LEARNER_INSTRUCTIONS,
  ],
  description: "Say how a practice ended, the moment that turned it and one thing to try",
  generate: reviewPractice,
  id: "review-practice",
  latencyBudget: { p50: 5, p95: 12 },
  name: "Practice review",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Only the person who practiced, right after it ended",
    reason:
      "Practice without good feedback improved nothing in the trial we read, and too much of it hurts whoever needs it most",
    waits: "Somebody looks at how it ended, which our rules already show, while this is written",
  },
  testCases: TEST_CASES,
};
