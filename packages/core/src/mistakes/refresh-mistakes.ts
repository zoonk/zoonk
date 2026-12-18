import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type Attempt, type Mistake, type StepKind, type TransactionClient } from "@zoonk/db";
import { type ChoiceItem, gradeChoiceAnswer } from "../learner/_utils/choice-items";
import { type ChoiceAnswer } from "../learner/contract";
import { gradeLessonAnswer } from "../lesson-player/_utils/grade-lesson-answer";
import {
  getAnsweredKind,
  lessonMistakeSnapshot,
} from "../lesson-player/_utils/lesson-mistake-snapshot";
import { getStepQuestion } from "../lesson-player/_utils/step-question";
import { getStepSampleAnswer } from "../lesson-player/_utils/step-sample-answer";
import { getActivityAnswerRules } from "../library/activities/activity-answers";
import { safeParseStepContent } from "../library/steps/contract/step-contract";
import {
  type RefreshedMistake,
  readRecordedAnswer,
  saveRefreshedMistakes,
  toReplay,
} from "./_utils/replay-refresh";
import { type MistakeReplay, readMistakeReplay } from "./mistake-replay";
import { isSameMistakeQuestion } from "./mistake-replay-identity";
import { readMistakeSnapshot } from "./mistake-snapshot";
import { matchesMistakeSource } from "./mistake-source-snapshot";

type ScreenContent = {
  content: unknown;
  id: string;
  pictures: unknown;
  variants: ReadonlyMap<string, unknown>;
};

export type FixedScreen = { after: ScreenContent; before: ScreenContent; kind: StepKind };
export type FixedItem = { after: ChoiceItem; before: ChoiceItem };

type LessonReplay = Extract<MistakeReplay, { kind: "lesson" }>;

type OpenMistake = Pick<Mistake, "id" | "itemId" | "snapshot" | "stepId" | "userId"> & {
  attempt: Pick<Attempt, "answer"> | null;
};

/** Their content is the whole question; other screens draw it from words or sentences. */
const CONTENT_KINDS = new Set<StepKind>([
  "activity",
  "check",
  "simulation",
  "spokenAnswer",
  "typedAnswer",
]);

function sameJson(left: unknown, right: unknown): boolean {
  const leftJson = JSON.stringify(left);
  const rightJson = JSON.stringify(right);
  return isDeepStrictEqual(JSON.parse(leftJson), JSON.parse(rightJson));
}

function parsedContent(kind: StepKind, content: unknown): unknown {
  const parsed = safeParseStepContent(kind, content);
  return parsed.success ? parsed.data : null;
}

/** The learner missed the screen's own content or one variant's; a learner's own version matches neither. */
function correctedContent({ screen, shown }: { screen: FixedScreen; shown: unknown }): unknown {
  const { after, before, kind } = screen;

  if (sameJson(parsedContent(kind, before.content), shown)) {
    return parsedContent(kind, after.content);
  }

  const key = [...before.variants].find(([, content]) =>
    sameJson(parsedContent(kind, content), shown),
  )?.[0];

  const variant = key === undefined ? undefined : after.variants.get(key);
  return variant === undefined ? null : parsedContent(kind, variant);
}

/** An activity's answer rules come from its content, so they're worked out again from the corrected one. */
function correctedStep<Step extends { kind: StepKind }>(moved: Step, content: unknown) {
  if (moved.kind !== "activity") {
    return { ...moved, content };
  }

  const parsed = safeParseStepContent("activity", content);

  return parsed.success
    ? { ...moved, content: parsed.data, ...getActivityAnswerRules(parsed.data) }
    : moved;
}

async function refreshLessonMistake({
  mistake,
  saved,
  screen,
}: {
  mistake: OpenMistake;
  saved: LessonReplay;
  screen: FixedScreen;
}): Promise<RefreshedMistake> {
  const snapshot = readMistakeSnapshot(mistake.snapshot);
  const shown = saved.lesson.step;
  const moved = { ...shown, id: screen.after.id };
  const entry = { id: mistake.id, movedToStepId: screen.after.id };

  // The copy holds the picture the learner saw, so a fix that redraws it leaves the whole copy as missed.
  const content =
    "content" in shown &&
    CONTENT_KINDS.has(shown.kind) &&
    sameJson(screen.before.pictures, screen.after.pictures)
      ? correctedContent({ screen, shown: shown.content })
      : null;

  if (!content) {
    return { ...entry, fixed: false, snapshot: { ...snapshot, replay: toReplay(saved, moved) } };
  }

  const replay = toReplay(saved, correctedStep(moved, content));
  const { step } = replay.lesson;
  const lesson = { ...replay.lesson, id: replay.lesson.lessonId };
  const answer = readRecordedAnswer(mistake.attempt);

  const grade = (target: typeof step) =>
    answer
      ? gradeLessonAnswer({ answer, lesson, step: target, useModel: false, userId: mistake.userId })
      : null;

  // Grading by code can disagree with the model that graded the answer, so it counts only when it
  // also finds the answer wrong on the question the learner saw.
  const before = await grade(shown);
  const verdict = before?.isCorrect === false ? await grade(step) : null;

  const regraded =
    answer &&
    verdict?.checked &&
    lessonMistakeSnapshot({
      answeredKind: getAnsweredKind({ answer, kind: step.kind }),
      lesson,
      step,
      verdict,
    });

  if (verdict?.isCorrect) {
    return { ...entry, fixed: true, snapshot: { ...snapshot, replay } };
  }

  if (regraded) {
    return { ...entry, fixed: false, snapshot: { ...snapshot, ...regraded } };
  }

  // A model graded this answer, and its feedback stays; the question and its sample answer move on.
  const oldSample = getStepSampleAnswer(shown, snapshot.format);

  return {
    ...entry,
    fixed: false,
    snapshot: {
      ...snapshot,
      correctAnswer:
        oldSample && snapshot.correctAnswer === oldSample
          ? getStepSampleAnswer(step, snapshot.format)
          : snapshot.correctAnswer,
      question: getStepQuestion(step) ?? snapshot.question,
      replay,
    },
  };
}

/** A fix keeps the options' order and right answers when their words change, so the old pick still applies. */
function toChoiceAnswer({
  answer,
  item,
}: {
  answer: string | null;
  item: ChoiceItem;
}): ChoiceAnswer | null {
  if (answer === null) {
    return { dontKnow: true };
  }

  if (item.format === "trueFalse") {
    return { isTrue: answer === "true" };
  }

  const texts = item.content.options.map((option) => option.text);
  const single = item.content.select === 1;
  const exact = texts.indexOf(answer);

  if (exact !== -1) {
    return single ? { selectedIndex: exact } : { selectedIndexes: [exact] };
  }

  // Picks are joined with "; ", which an option's own words can hold too, so match whole options.
  const indexes = texts.flatMap((text, index) =>
    `; ${answer}; `.includes(`; ${text}; `) ? [index] : [],
  );

  const joined = indexes.map((index) => texts[index] ?? "").join("; ");

  return !single && joined.length === answer.length ? { selectedIndexes: indexes } : null;
}

function refreshItemMistake({
  item,
  mistake,
}: {
  item: FixedItem;
  mistake: OpenMistake;
}): RefreshedMistake | null {
  const saved = readMistakeReplay(mistake.snapshot);
  const before: MistakeReplay = { item: item.before, kind: "item" };

  const missedBefore = saved
    ? isSameMistakeQuestion({ answered: before, saved })
    : matchesMistakeSource({ replay: before, snapshot: mistake.snapshot });

  const snapshot = readMistakeSnapshot(mistake.snapshot);

  const answer = missedBefore
    ? toChoiceAnswer({ answer: snapshot.answer, item: item.before })
    : null;

  return answer
    ? {
        fixed: false,
        id: mistake.id,
        movedToStepId: null,
        snapshot: { ...snapshot, ...gradeChoiceAnswer({ answer, item: item.after }).snapshot },
      }
    : null;
}

async function refreshMistake({
  items,
  mistake,
  screens,
}: {
  items: readonly FixedItem[];
  mistake: OpenMistake;
  screens: readonly FixedScreen[];
}): Promise<RefreshedMistake | null> {
  const saved = readMistakeReplay(mistake.snapshot);

  if (saved?.kind === "lesson") {
    const screen = screens.find(({ before }) => before.id === saved.lesson.step.id);
    return screen ? refreshLessonMistake({ mistake, saved, screen }) : null;
  }

  const itemId = saved?.kind === "item" ? saved.item.id : mistake.itemId;
  const item = items.find(({ before }) => before.id === itemId);
  return item && (saved || !mistake.stepId) ? refreshItemMistake({ item, mistake }) : null;
}

/**
 * Open mistakes keep a copy of the question the learner missed, so they still replay it after a
 * lesson is written again. In the transaction of a fix that corrects that question, the copy
 * becomes the corrected question and the learner's recorded answer is graded again against it; a
 * mistake the correction makes right leaves the notebook. A copy that isn't the version the fix
 * changed, such as a learner's own version, only follows its screen to the new id.
 */
export async function refreshFixedMistakes(
  tx: TransactionClient,
  { items, screens }: { items: readonly FixedItem[]; screens: readonly FixedScreen[] },
): Promise<void> {
  const stepIds = screens.map(({ before }) => before.id);
  const itemIds = items.map(({ before }) => before.id);

  if (stepIds.length === 0 && itemIds.length === 0) {
    return;
  }

  // oxlint-disable-next-line zoonk/visible-mistakes -- A content repair updates every saved copy, including one a mock still hides.
  const mistakes = await tx.mistake.findMany({
    select: {
      attempt: { select: { answer: true } },
      id: true,
      itemId: true,
      snapshot: true,
      stepId: true,
      userId: true,
    },
    where: {
      OR: [
        ...stepIds.map((id) => ({
          snapshot: { equals: id, path: ["replay", "lesson", "step", "id"] },
        })),
        ...itemIds.map((id) => ({ snapshot: { equals: id, path: ["replay", "item", "id"] } })),
        ...(itemIds.length > 0 ? [{ itemId: { in: itemIds }, stepId: null }] : []),
      ],
      status: "open",
    },
  });

  const refreshed = await Promise.all(
    mistakes.map((mistake) => refreshMistake({ items, mistake, screens })),
  );

  await saveRefreshedMistakes(
    tx,
    refreshed.filter((mistake) => mistake !== null),
  );
}
