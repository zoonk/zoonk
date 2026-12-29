import "server-only";
import { type Goal, type Step, type StepKind, and, db, eq, matching, sql, tables } from "@zoonk/db";
import { countWords } from "@zoonk/utils/string";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { LESSON_RUN_KINDS, findCountedGoals } from "../../lesson-player/_utils/lesson-runs";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { safeParseStepContent } from "../../library/steps/contract/step-contract";
import { CAPSULE_LEDGER_KIND } from "../../milestones/award-milestones";
import { fillBlankSentence } from "../../player/contracts/check-answer";
import { filterSkippedSteps } from "../activities/language-activities";
import { loadSkippedActivities } from "../activities/skipped-activities";
import { createWordFinder, toLineKey } from "./find-words";
import { isLineToWrite } from "./line-recall";
import { type LineForm, type ReturningLine } from "./pick-returning-lines";

const MAX_SAID = 6;

const LINE_KINDS = [
  "fillBlank",
  "listening",
  "reading",
  "reply",
  "spokenAnswer",
  "translation",
  "typedAnswer",
] as const satisfies StepKind[];

function isLineKind(kind: StepKind): kind is (typeof LINE_KINDS)[number] {
  return LINE_KINDS.some((line) => line === kind);
}

type LineRow = Pick<Step, "content" | "id"> & {
  kind: (typeof LINE_KINDS)[number];
  sentence: string | null;
  word: string | null;
};

type FoundLine = {
  forms: readonly LineForm[];
  /** What the screen asks for, when that's only part of its line. */
  asked?: string;
  text: string;
};

function readLine({ content, kind, sentence, word }: LineRow): FoundLine | null {
  switch (kind) {
    case "reading":
      return sentence ? { forms: ["build"], text: sentence } : null;
    case "reply":
      return sentence ? { forms: ["reply"], text: sentence } : null;
    case "listening":
      return sentence ? { forms: ["hear"], text: sentence } : null;
    case "translation":
      return word ? { forms: ["choose"], text: word } : null;
    case "typedAnswer": {
      const typed = safeParseStepContent("typedAnswer", content);
      const text = typed.success ? typed.data.sampleAnswer : "";
      return text && isLineToWrite(text) ? { forms: ["write"], text } : null;
    }
    case "spokenAnswer":
      // Only a sentence has the tiles a learner who can't talk builds it from.
      return sentence
        ? { forms: countWords(sentence) <= MAX_SAID ? ["say", "build"] : ["build"], text: sentence }
        : null;
    case "fillBlank": {
      const blank = safeParseStepContent("fillBlank", content);

      return blank.success
        ? {
            asked: blank.data.answers.join(" "),
            forms: ["blank"],
            text: fillBlankSentence(blank.data.template, blank.data.answers),
          }
        : null;
    }
    default:
      return kind satisfies never;
  }
}

/**
 * The lines of the lessons the learner finished before `before` that hold any of the words, one
 * entry for each way a screen can ask for one. Internal: `learner` comes from the session.
 */
export async function loadReturningLines({
  activeGoal,
  before,
  exceptLessonId = null,
  language,
  learner: { organizationId, userId },
  targetLanguage,
  words,
}: {
  /** A GET path's goal, already loaded. */
  activeGoal?: Goal | null;
  before: Date;
  /** The lesson being played, whose own screens never bring its words back. */
  exceptLessonId?: string | null;
  language: string;
  learner: LearnerScope;
  targetLanguage: string;
  words: readonly { id: string; text: string }[];
}): Promise<ReturningLine[]> {
  if (words.length === 0) {
    return [];
  }

  const [goalIds, skipped] = await Promise.all([
    findCountedGoals(db, { organizationId, userId }),
    loadSkippedActivities({ activeGoal, targetLanguage, userId }),
  ]);

  const counted = goalIds ? sql`AND run.goal_id = ANY(${sql.param(goalIds)}::uuid[])` : sql``;

  const finished = sql`
    SELECT (run.content_ids ->> 'lessonId')::uuid FROM learning_events AS run
    WHERE run.user_id = ${userId}::uuid AND run.ended_at < ${before}
      AND run.kind::text = ANY(${sql.param([...LESSON_RUN_KINDS])}::text[])
      AND run.lesson_kind IS DISTINCT FROM ${CAPSULE_LEDGER_KIND}
      AND run.content_ids ->> 'lessonId' <> ${exceptLessonId ?? ""}
      ${counted}
  `;

  const { lessons, sentences, steps, words: taught } = tables;

  const rows = await db
    .select({
      content: steps.content,
      id: steps.id,
      kind: steps.kind,
      sentence: sentences.sentence,
      word: taught.word,
    })
    .from(steps)
    .innerJoin(lessons, eq(lessons.id, steps.lessonId))
    .leftJoin(sentences, eq(sentences.id, steps.sentenceId))
    .leftJoin(taught, eq(taught.id, steps.wordId))
    .where(
      and(
        sql`${steps.lessonId} IN (${finished})`,
        matching.steps({ ...CURRENT_STEPS, kind: { in: [...LINE_KINDS] } }),
        matching.lessons({ language, setAsideAt: { isNull: true }, targetLanguage }),
      ),
    );

  const find = createWordFinder({ language: targetLanguage, words });

  const played = rows.flatMap(({ kind, ...row }) => (isLineKind(kind) ? [{ ...row, kind }] : []));

  return filterSkippedSteps({ activities: skipped ?? [], steps: played }).flatMap((row) => {
    const line = readLine(row);
    const held = line ? find(line.asked ?? line.text) : [];

    return line && held.length > 0
      ? line.forms.map((form) => ({
          form,
          size: countWords(line.text),
          stepId: row.id,
          text: toLineKey({ language: targetLanguage, text: line.text }),
          wordIds: new Set(held.map((word) => word.id)),
        }))
      : [];
  });
}
