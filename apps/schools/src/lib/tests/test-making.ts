import {
  changeRoundTestAction,
  findRoundTopicsAction,
  readRoundBankAction,
  swapRoundQuestionAction,
} from "@/lib/rounds/round-actions";
import {
  changeTestAction,
  findTopicsAction,
  readBankAction,
  swapQuestionAction,
  writeQuestionAction,
} from "@/lib/tests/test-actions";
import { type OwnQuestion } from "@zoonk/core/schools/tests/own-question";

type QuestionChange =
  | { itemId: string; kind: "add" }
  | { kind: "drop"; questionId: string }
  | { kind: "own"; question: OwnQuestion; skillId: string | null };

type AskedBank = { itemId?: string; most?: number; skillId?: string };

/** What can be done to the questions of a test being made, whoever it's for: one class, or many at once. */
export type TestMaking = {
  change: (change: QuestionChange) => ReturnType<typeof changeTestAction>;
  findTopics: (typed: string) => ReturnType<typeof findTopicsAction>;
  readBank: (asked: AskedBank) => ReturnType<typeof readBankAction>;
  swap: (questionId: string) => ReturnType<typeof swapQuestionAction>;
  /** Null where no model writes one. */
  write: ((skillId: string) => ReturnType<typeof writeQuestionAction>) | null;
};

export function makeClassTest(assignmentId: string): TestMaking {
  return {
    change: (change) => changeTestAction({ assignmentId, change }),
    findTopics: (typed) => findTopicsAction({ assignmentId, typed }),
    readBank: (asked) => readBankAction({ assignmentId, ...asked }),
    swap: (questionId) => swapQuestionAction({ assignmentId, questionId }),
    write: (skillId) => writeQuestionAction({ assignmentId, skillId }),
  };
}

export function makeRoundTest(roundTestId: string): TestMaking {
  return {
    change: (change) => changeRoundTestAction({ change, roundTestId }),
    findTopics: (typed) => findRoundTopicsAction({ roundTestId, typed }),
    readBank: (asked) => readRoundBankAction({ roundTestId, ...asked }),
    swap: (questionId) => swapRoundQuestionAction({ questionId, roundTestId }),
    write: null,
  };
}
