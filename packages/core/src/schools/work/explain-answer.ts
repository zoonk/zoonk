import {
  type ChoiceItem,
  getChoiceCorrectAnswer,
  gradeChoiceAnswer,
} from "../../learner/_utils/choice-items";
import { gradeMathAnswer } from "../../learner/_utils/math-items";
import { choiceAnswerSchema } from "../../learner/contract";
import { withWrittenNumbers } from "../../library/items/item-math";
import { gradeOrderedMatch } from "../../sessions/_utils/match-items";
import { gradeArrangedOrder } from "../../sessions/_utils/order-items";
import { type QuestionAnswer } from "../../sessions/contract";
import { type GivenQuestion } from "./assignment-content";
import { toBankQuestion } from "./grade-question";

type Explained = {
  correctAnswer: QuestionAnswer | null;
  explanation: string | null;
  formattedAnswer?: string;
  workedSteps: string[];
};

const NOTHING: Explained = { correctAnswer: null, explanation: null, workedSteps: [] };

function explainChoice({
  answer,
  shown,
}: {
  answer: QuestionAnswer;
  shown: ChoiceItem;
}): Explained {
  const given = choiceAnswerSchema.safeParse(answer).data ?? { dontKnow: true as const };

  return {
    correctAnswer: getChoiceCorrectAnswer(shown),
    explanation: gradeChoiceAnswer({ answer: given, item: shown }).snapshot.explanation ?? null,
    workedSteps: [],
  };
}

/**
 * The right answer and why, once the student has answered, with every place counted in their version.
 * Only for work that teaches: a test keeps its answers until its results open.
 */
export function explainAnswer({
  answer,
  choices,
  question,
}: {
  answer: QuestionAnswer;
  choices: readonly number[];
  question: GivenQuestion;
}): Explained {
  const item = toBankQuestion(question);

  switch (item.format) {
    case "matchPairs":
      return gradeOrderedMatch({ answer, item, order: choices });
    case "multipleChoice":
      return explainChoice({
        answer,
        shown: {
          ...item,
          content: {
            ...item.content,
            options: choices.flatMap((index) => item.content.options[index] ?? []),
          },
        },
      });
    case "trueFalse":
      return explainChoice({ answer, shown: item });
    case "numeric":
      return gradeMathAnswer({
        answer: "number" in answer ? answer.number : null,
        item,
        version: withWrittenNumbers({ ...item.content, language: item.language }),
      });
    case "order":
      return gradeArrangedOrder({ answer, item, order: choices });
    case "essay":
    case "spoken":
    case "typed":
      return NOTHING;
    default:
      throw new Error("Unknown question format.");
  }
}
