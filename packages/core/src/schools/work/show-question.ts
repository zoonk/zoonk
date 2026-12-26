import { toQuestionView } from "../../learner/_utils/choice-items";
import { toMathQuestionView } from "../../learner/_utils/math-items";
import { toTypedQuestionView } from "../../learner/_utils/typed-items";
import { withWrittenNumbers } from "../../library/items/item-math";
import { withLearnerVisual } from "../../library/quality/learner-visual";
import { toOrderedMatchQuestion } from "../../sessions/_utils/match-items";
import { toArrangedOrderQuestion } from "../../sessions/_utils/order-items";
import { type GivenQuestion } from "./assignment-content";
import { toBankQuestion } from "./grade-question";

const NO_EXTRAS = { entry: null, key: null, left: null, right: null, select: null, unit: null };

function toView(question: GivenQuestion, choices: readonly number[]) {
  const item = toBankQuestion(question);

  switch (item.format) {
    case "matchPairs":
      return toOrderedMatchQuestion({ item, order: choices });
    case "multipleChoice":
      return toQuestionView({
        ...item,
        content: {
          ...item.content,
          options: choices.flatMap((index) => item.content.options[index] ?? []),
        },
      });
    case "trueFalse":
      return toQuestionView(item);
    case "numeric":
      return toMathQuestionView({
        item,
        version: withWrittenNumbers({ ...item.content, language: item.language }),
      });
    case "order":
      return toArrangedOrderQuestion({ item, order: choices });
    case "typed":
      return toTypedQuestionView(item);
    case "essay":
    case "spoken":
      return {
        context: item.content.context,
        format: item.format,
        image: null,
        itemId: item.id,
        options: null,
        question: item.content.question,
        visual: null,
      };
    default:
      throw new Error("Unknown question format.");
  }
}

/** A recording's words answer its questions, so they stay out until the work is handed in. */
function toShownSet({
  isHandedIn,
  set,
}: {
  isHandedIn: boolean;
  set: GivenQuestion["set"];
}): GivenQuestion["set"] {
  return (
    set &&
    withLearnerVisual({
      ...set,
      listening: set.listening && {
        ...set.listening,
        transcript: isHandedIn ? set.listening.transcript : null,
      },
    })
  );
}

/**
 * The question as one version asks it, with nothing that gives its answer away. Not the bank's own id either:
 * elsewhere in Zoonk that id is enough to ask about the question.
 */
export function showQuestion({
  choices,
  isHandedIn = false,
  question,
}: {
  choices: readonly number[];
  /** Its answers show beside it, and nobody who sees it can answer it again. */
  isHandedIn?: boolean;
  question: GivenQuestion;
}) {
  const { itemId: questionId, ...view } = toView(question, choices);

  return {
    ...NO_EXTRAS,
    ...view,
    citation: question.citation,
    points: question.points,
    questionId,
    set: toShownSet({ isHandedIn, set: question.set }),
    skillId: question.skillId,
  };
}
