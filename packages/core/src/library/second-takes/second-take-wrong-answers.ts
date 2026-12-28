import "server-only";
import { asc, db } from "@zoonk/db";
import { parseItemContent } from "../items/item-content";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { safeParseStepContent } from "../steps/contract/step-contract";

const MAX_WRONG_ANSWERS = 12;

/** The screens a drawn lesson or one on a tool asks something on; any other of these kinds holds nothing here. */
const DRAWN_KINDS: ("activity" | "explanation")[] = ["activity", "explanation"];

type SourceQuestion = {
  content: unknown;
  item: { content: unknown; format: string; skillId: string } | null;
  kind: string;
};

function getWrongLanguageOptions(content: unknown) {
  const exercise = safeParseStepContent("multipleChoice", content).data;
  const question = exercise?.question ?? exercise?.context;

  return exercise && question
    ? exercise.options
        .filter((option) => !option.isCorrect)
        .map(({ feedback, text }) => ({ answer: text, question, reason: feedback }))
    : [];
}

/** Somebody can put a situation on any of the lesson's other endings, and one reason answers them all. */
function getWrongEndings(content: unknown) {
  const board = safeParseStepContent("activity", content).data;

  if (board?.template !== "categorize" || !board.fields.drawn) {
    return [];
  }

  const { drawn, groups, items } = board.fields;

  return items.map((item) => ({
    answer: groups
      .filter(({ id }) => id !== item.groupId)
      .map(({ label }) => label)
      .join(" / "),
    question: `${drawn.asks.find(({ itemId }) => itemId === item.id)?.ask ?? board.prompt} ${item.text}`,
    reason: item.why,
  }));
}

/** What a tool's own fields say of the tries people get wrong: what came out, and why. */
function getToolMistakes(content: unknown) {
  const activity = safeParseStepContent("activity", content).data;

  if (activity?.template === "codeRunner") {
    return activity.fields.mistakes.map(({ feedback, output }) => ({
      answer: output,
      question: activity.prompt,
      reason: feedback,
    }));
  }

  return activity?.template === "sqlPlayground"
    ? activity.fields.mistakes.map(({ feedback, mistake }) => ({
        answer: mistake,
        question: activity.prompt,
        reason: feedback,
      }))
    : [];
}

function getWrongTries(content: unknown) {
  const drawn = safeParseStepContent("explanation", content).data?.drawn;

  return drawn?.kind === "try"
    ? drawn.misses.map(({ line, word }) => ({ answer: word, question: drawn.ask, reason: line }))
    : [];
}

function getWrongAnswers({ item, content, kind }: SourceQuestion, skillId: string) {
  if (item?.format === "multipleChoice" && item.skillId === skillId) {
    const parsed = parseItemContent({ content: item.content, format: "multipleChoice" });

    if (parsed.format === "multipleChoice") {
      return parsed.content.options
        .filter((option) => !option.isCorrect)
        .map(({ misconception, reason, text }) => ({
          answer: text,
          question: parsed.content.question,
          reason: misconception ? `${misconception}: ${reason}` : reason,
        }));
    }
  }

  if (kind === "multipleChoice") {
    return getWrongLanguageOptions(content);
  }

  if (kind === "activity") {
    return [...getWrongEndings(content), ...getToolMistakes(content)];
  }

  if (kind === "explanation") {
    return getWrongTries(content);
  }

  const check = kind === "check" ? safeParseStepContent("check", content).data : null;

  return (
    check?.options
      .filter((option) => !option.isCorrect)
      .map(({ reason, text }) => ({ answer: text, question: check.question, reason })) ?? []
  );
}

export async function loadSecondTakeWrongAnswers({
  lessonId,
  skillId,
}: {
  lessonId: string;
  skillId: string;
}) {
  const questions = await db.query.steps.findMany({
    columns: { content: true, kind: true },
    orderBy: (row) => [asc(row.position), asc(row.id)],
    where: {
      ...CURRENT_STEPS,
      AND: [
        // A drawn lesson teaches one idea, whichever of its skills its screens were saved with.
        { OR: [{ skillId }, { skillId: { isNull: true } }, { kind: { in: DRAWN_KINDS } }] },
        {
          OR: [
            { kind: { in: ["check", "multipleChoice", ...DRAWN_KINDS] } },
            { item: { format: "multipleChoice", skillId } },
          ],
        },
      ],
      lessonId,
    },
    with: { item: { columns: { content: true, format: true, skillId: true } } },
  });

  const wrong = questions.flatMap((question) => getWrongAnswers(question, skillId));

  return [...new Map(wrong.map((answer) => [JSON.stringify(answer), answer])).values()].slice(
    0,
    MAX_WRONG_ANSWERS,
  );
}
