import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type HeardQuestions,
  findHeardQuestionProblems,
} from "@zoonk/ai/tasks/schools/heard-questions-schema";
import {
  type WriteHeardQuestionsParams,
  writeHeardQuestions,
} from "@zoonk/ai/tasks/schools/write-heard-questions";
import { TEST_CASES } from "./test-cases";

const checkQuestions: TaskCodeChecks<never> = ({ output, testCase }) => {
  const { count, pictures } = testCase.userInput as WriteHeardQuestionsParams;
  const { questions } = JSON.parse(output) as HeardQuestions;

  const problems = questions.flatMap((question, index) =>
    findHeardQuestionProblems({ pictures, question }).map(
      (problem) => `Question ${index + 1}: ${problem}`,
    ),
  );

  const isWhole = questions.length === count;

  return {
    judgedOutput: output,
    passed: problems.length === 0 && isWhole ? 1 : 0,
    problems: isWhole ? problems : [`It has ${questions.length} questions`, ...problems],
    total: 1,
  };
};

export const writeHeardQuestionsTask: Task<WriteHeardQuestionsParams, HeardQuestions, never> = {
  codeChecks: checkQuestions,
  criteria: [
    {
      expectations:
        "Cover every written word and answer as a child of 6 who never met the lesson and hears each line once. Notice two answers that could both be right, one only its words give away, and one that needs something its screen doesn't show.",
      id: "standsAlone",
      label: "Can be done alone, with the words covered",
    },
    {
      expectations:
        "Read LESSON and ALREADY_ASKED. Notice a question on another skill, and one that asks what's there in other words or with the same things.",
      id: "asksSkill",
      label: "Asks the skill, in a new way",
    },
    {
      expectations:
        "Picture each drawing at the size of a thumb, a new one beside the lesson's. Notice a new one where the lesson has it, anything written, and one a child could call something else.",
      id: "picturesDecide",
      label: "The lesson's pictures, and answers told apart by them",
    },
  ],
  description: "Write more questions for children who don't read yet, with their lesson's pictures",
  generate: writeHeardQuestions,
  id: "write-heard-questions",
  name: "Write questions that are heard",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Nobody: a child hears them, in practice and in a test",
    reason: "Every school that asks this skill gets these",
    waits: "The teacher who asked, for a few minutes",
  },
  testCases: TEST_CASES,
};
