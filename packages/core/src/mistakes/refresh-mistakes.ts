import "server-only";
import { type Mistake, type StepKind, prisma } from "@zoonk/db";
import { z } from "zod";
import {
  type ChoiceItem,
  gradeChoiceAnswer,
  parseChoiceItem,
} from "../learner/_utils/choice-items";
import { type ChoiceAnswer } from "../learner/contract";
import { gradeLessonAnswer } from "../lesson-player/_utils/grade-lesson-answer";
import {
  getAnsweredKind,
  lessonMistakeSnapshot,
} from "../lesson-player/_utils/lesson-mistake-snapshot";
import { findPlayableStepRow } from "../lesson-player/_utils/lesson-rows";
import { loadPlayableSteps } from "../lesson-player/_utils/load-playable-steps";
import { getStepQuestion } from "../lesson-player/_utils/step-question";
import { getStepSampleAnswer } from "../lesson-player/_utils/step-sample-answer";
import { lessonStepAnswerSchema } from "../lesson-player/contract";
import { isAnswerableStep } from "../lesson-player/lesson-run";
import { ITEM_IMAGE_INCLUDE } from "../library/items/item-image";
import { ITEM_SET_INCLUDE } from "../library/items/item-sets";
import { type MistakeReplay, readMistakeReplay } from "./mistake-replay";
import { isSameMistakeQuestion } from "./mistake-replay-identity";
import { type RecordedMistakeSnapshot, readMistakeSnapshot } from "./mistake-snapshot";

/** Typed and spoken answers were graded by a model, so their verdict and feedback stay as given. */
const MODEL_GRADED_KINDS = new Set<StepKind>(["spokenAnswer", "typedAnswer"]);

type OpenMistake = Pick<Mistake, "attemptId" | "id" | "snapshot" | "stepId" | "userId">;
type LessonReplay = Extract<MistakeReplay, { kind: "lesson" }>;
type ItemReplay = Extract<MistakeReplay, { kind: "item" }>;

type Refreshed = { fixed: boolean; snapshot: RecordedMistakeSnapshot; stepId?: string };

async function readRecordedLessonAnswer(attemptId: string | null, userId: string) {
  const attempt = attemptId
    ? await prisma.attempt.findFirst({ select: { answer: true }, where: { id: attemptId, userId } })
    : null;

  return lessonStepAnswerSchema.safeParse(attempt?.answer).data ?? null;
}

async function refreshLessonMistake({
  mistake,
  saved,
  stepId,
}: {
  mistake: OpenMistake;
  saved: LessonReplay | null;
  stepId: string;
}): Promise<Refreshed | null> {
  const row = await findPlayableStepRow({ stepId, userId: mistake.userId });
  const [step] = row ? await loadPlayableSteps({ lesson: row.lesson, rows: [row] }) : [];

  if (!row || !step || !isAnswerableStep(step)) {
    return null;
  }

  const snapshot = readMistakeSnapshot(mistake.snapshot);
  const answer = await readRecordedLessonAnswer(mistake.attemptId, mistake.userId);
  const answeredKind = answer ? getAnsweredKind({ answer, kind: step.kind }) : step.kind;

  const verdict =
    answer && !MODEL_GRADED_KINDS.has(answeredKind)
      ? await gradeLessonAnswer({
          answer,
          lesson: row.lesson,
          step,
          useModel: false,
          userId: mistake.userId,
        })
      : null;

  const regraded =
    verdict?.checked && lessonMistakeSnapshot({ answeredKind, lesson: row.lesson, step, verdict });

  if (verdict && regraded) {
    return { fixed: verdict.isCorrect, snapshot: { ...snapshot, ...regraded }, stepId: step.id };
  }

  const oldSample = saved ? getStepSampleAnswer(saved.lesson.step) : null;

  const replay: LessonReplay = {
    kind: "lesson",
    lesson: {
      language: row.lesson.language,
      lessonId: row.lesson.id,
      level: row.lesson.level,
      step,
      targetLanguage: row.lesson.targetLanguage,
    },
  };

  return {
    fixed: false,
    snapshot: {
      ...snapshot,
      correctAnswer:
        oldSample && snapshot.correctAnswer === oldSample
          ? getStepSampleAnswer(step)
          : snapshot.correctAnswer,
      question: getStepQuestion(step) ?? snapshot.question,
      replay,
    },
    stepId: step.id,
  };
}

/** The options' order and right answers stay when a question's words change, so the old picks still apply. */
function toChoiceAnswer({
  answer,
  item,
}: {
  answer: string | null;
  item: ItemReplay["item"];
}): ChoiceAnswer | null {
  if (answer === null) {
    return { dontKnow: true };
  }

  if (item.format === "trueFalse") {
    return { isTrue: answer === "true" };
  }

  if (item.format !== "multipleChoice") {
    return null;
  }

  const picked = new Set(answer.split("; "));

  const indexes = item.content.options.flatMap((option, index) =>
    picked.has(option.text) ? [index] : [],
  );

  return item.content.select === 1
    ? { selectedIndex: indexes[0] ?? -1 }
    : { selectedIndexes: indexes };
}

async function refreshItemMistake({
  mistake,
  saved,
}: {
  mistake: OpenMistake;
  saved: ItemReplay;
}): Promise<Refreshed | null> {
  const row = await prisma.item.findUnique({
    include: { ...ITEM_IMAGE_INCLUDE, ...ITEM_SET_INCLUDE },
    where: { id: saved.item.id },
  });

  const item: ChoiceItem | null = row && !row.retiredAt ? parseChoiceItem(row) : null;

  if (!item || isSameMistakeQuestion({ answered: { item, kind: "item" }, saved })) {
    return null;
  }

  const snapshot = readMistakeSnapshot(mistake.snapshot);
  const answer = toChoiceAnswer({ answer: snapshot.answer, item: saved.item });

  if (!answer) {
    return null;
  }

  const graded = gradeChoiceAnswer({ answer, item });
  return { fixed: false, snapshot: { ...snapshot, ...graded.snapshot } };
}

async function refreshMistake({
  itemIds,
  mistake,
  screens,
}: {
  itemIds: ReadonlySet<string>;
  mistake: OpenMistake;
  screens: ReadonlyMap<string, string>;
}): Promise<Refreshed | null> {
  const saved = readMistakeReplay(mistake.snapshot);

  if (saved?.kind === "item") {
    return itemIds.has(saved.item.id) ? refreshItemMistake({ mistake, saved }) : null;
  }

  const shownId = saved ? saved.lesson.step.id : mistake.stepId;
  const stepId = shownId ? screens.get(shownId) : undefined;
  return stepId ? refreshLessonMistake({ mistake, saved, stepId }) : null;
}

/**
 * Open mistakes keep a copy of the question the learner missed, so they replay it after a lesson
 * is written again. A question staff corrected replaces that copy, graded again against the
 * learner's recorded answer; one the correction makes right leaves the notebook. Each mistake is
 * its own statement, and one the learner fixed meanwhile keeps their result.
 */
export async function refreshMistakes({
  itemIds,
  screens,
}: {
  itemIds: readonly string[];
  screens: ReadonlyMap<string, string>;
}): Promise<void> {
  const stepIds = [...screens.keys()];

  const mistakes = await prisma.mistake.findMany({
    select: { attemptId: true, id: true, snapshot: true, stepId: true, userId: true },
    where: {
      OR: [
        ...(stepIds.length > 0 ? [{ stepId: { in: stepIds } }] : []),
        ...stepIds.map((id) => ({
          snapshot: { equals: id, path: ["replay", "lesson", "step", "id"] },
        })),
        ...itemIds.map((id) => ({ snapshot: { equals: id, path: ["replay", "item", "id"] } })),
      ],
      status: "open",
    },
  });

  const fixedItemIds = new Set(itemIds);

  for (const mistake of mistakes) {
    // oxlint-disable-next-line no-await-in-loop -- one learner's mistake per statement
    const refreshed = await refreshMistake({ itemIds: fixedItemIds, mistake, screens });

    if (refreshed) {
      const now = new Date();
      const serialized = JSON.stringify(refreshed.snapshot);
      const snapshot: unknown = JSON.parse(serialized);

      // oxlint-disable-next-line no-await-in-loop -- one learner's mistake per statement
      await prisma.mistake.updateMany({
        data: {
          snapshot: z.record(z.string(), z.json()).parse(snapshot),
          ...(refreshed.stepId ? { stepId: refreshed.stepId } : {}),
          ...(refreshed.fixed ? { fixedAt: now, status: "fixed" } : {}),
        },
        where: { id: mistake.id, status: "open" },
      });
    }
  }
}
