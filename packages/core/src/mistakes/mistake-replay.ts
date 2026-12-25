import "server-only";
import { type CourseLevel, type Filter, type Mistake, type TransactionClient, db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { readDatabaseFacts } from "../_utils/read-database-facts";
import { readRecordedMath } from "../learner/_utils/math-items";
import { findPlayableStepRows } from "../lesson-player/_utils/lesson-rows";
import { loadPlayableSteps } from "../lesson-player/_utils/load-playable-steps";
import { withPracticeGuide } from "../lesson-player/_utils/practice-guide";
import { isAnswerableStep } from "../lesson-player/lesson-run";
import { type PlayableLibraryStep } from "../lesson-player/playable-lesson";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { ITEM_IMAGE_INCLUDE } from "../library/items/item-image";
import { type MathVersion, withRecordedNumbers } from "../library/items/item-math";
import { ITEM_SET_INCLUDE } from "../library/items/item-sets";
import { type SessionItem, parseSessionItem } from "../sessions/_utils/session-items";
import { isSameMistakeQuestion } from "./mistake-replay-identity";
import { matchesMistakeSource, matchesRecordedMathSource } from "./mistake-source-snapshot";

export type MistakeLessonReplay = {
  level: CourseLevel;
  language: string;
  lessonId: string;
  /** The turns of a guided practice the learner missed, which are what comes back. */
  missed?: string[];
  step: PlayableLibraryStep;
  targetLanguage: string | null;
};

export type MistakeReplay =
  | { item: SessionItem; kind: "item"; math?: MathVersion | null }
  | { kind: "lesson"; lesson: MistakeLessonReplay };

type ReplaySource = Pick<Mistake, "itemId" | "stepId"> & {
  snapshot: unknown;
  attemptId?: string | null;
};

const storedReplaySchema = z.custom<MistakeReplay>(
  (value: unknown) =>
    isJsonObject(value) &&
    ((value.kind === "item" && isJsonObject(value.item)) ||
      (value.kind === "lesson" && isJsonObject(value.lesson) && isJsonObject(value.lesson.step))),
);

/** What code works out again on every read: an item's numbers, and the turns a practice is played in. */
function workedOut(replay: MistakeReplay): MistakeReplay {
  if (replay.kind === "lesson") {
    const { lesson } = replay;
    return { ...replay, lesson: { ...lesson, step: withPracticeGuide(lesson.step, lesson) } };
  }

  if (replay.item.format !== "numeric" || !replay.math) {
    return replay;
  }

  const math = withRecordedNumbers({
    ...replay.item.content,
    language: replay.item.language,
    values: replay.math.values,
  });

  return math ? { ...replay, math } : replay;
}

/** Private payloads are written only by core; public snapshot parsing strips this field. */
export function readMistakeReplay(snapshot: unknown): MistakeReplay | null {
  const replay = isJsonObject(snapshot) ? snapshot.replay : null;

  return isJsonObject(replay) && typeof replay.kind === "string" && replay.kind in replay
    ? workedOut(storedReplaySchema.parse(replay))
    : null;
}

type LoadedReplay = MistakeReplay & { tutorAvailable: boolean };

type PlayableStepRows = Awaited<ReturnType<typeof findPlayableStepRows>>;

export async function loadLessonReplays(
  rows: PlayableStepRows,
  tx: TransactionClient = db,
): Promise<Map<string, MistakeLessonReplay[]>> {
  const lessonIds = [...new Set(rows.map((row) => row.lessonId))];

  const loaded = await readDatabaseFacts(
    tx,
    ...lessonIds.map((lessonId) => async () => {
      const group = rows.filter((row) => row.lessonId === lessonId);
      const first = group[0];

      if (!first) {
        return [];
      }

      const steps = await loadPlayableSteps({ lesson: first.lesson, rows: group, tx });

      return steps
        .filter((step) => isAnswerableStep(step))
        .map((step): MistakeLessonReplay => ({
          language: first.lesson.language,
          lessonId,
          level: first.lesson.level,
          step,
          targetLanguage: first.lesson.targetLanguage,
        }));
    }),
  );

  const byStep = new Map<string, MistakeLessonReplay[]>();

  for (const replay of loaded.flat()) {
    byStep.set(replay.step.id, [...(byStep.get(replay.step.id) ?? []), replay]);
  }

  return byStep;
}

function selectOriginalStep({
  candidates,
  snapshot,
}: {
  candidates: LoadedReplay[];
  snapshot: unknown;
}): LoadedReplay | null {
  const matching = candidates.filter((candidate) =>
    matchesMistakeSource({ replay: candidate, snapshot }),
  );

  const original = matching[0];

  return original &&
    matching.every((candidate) => isSameMistakeQuestion({ answered: original, saved: candidate }))
    ? original
    : null;
}

function originalItemReplay({
  item,
  answer,
  snapshot,
}: {
  item: Parameters<typeof parseSessionItem>[0] | undefined;
  answer: unknown;
  snapshot: unknown;
}): LoadedReplay | null {
  const parsed = item ? parseSessionItem(item) : null;

  if (!parsed) {
    return null;
  }

  if (parsed.format === "numeric") {
    const recorded = readRecordedMath(answer);

    const math = recorded
      ? withRecordedNumbers({
          ...parsed.content,
          language: parsed.language,
          values: recorded.values,
        })
      : null;

    const replay: LoadedReplay | null = math
      ? { item: parsed, kind: "item", math, tutorAvailable: true }
      : null;

    return replay && matchesRecordedMathSource({ replay, snapshot }) ? replay : null;
  }

  const replay: LoadedReplay = { item: parsed, kind: "item", tutorAvailable: true };
  return matchesMistakeSource({ replay, snapshot }) ? replay : null;
}

/** A team's questions and lessons the learner can no longer open, since a mistake keeps its own copy. */
async function loadHiddenSources({
  itemIds,
  lessonIds,
  tx,
  userId,
}: {
  itemIds: readonly string[];
  lessonIds: readonly string[];
  tx: TransactionClient;
  userId: string;
}): Promise<Set<string>> {
  const left = { organization: { NOT: { members: { userId } } } } satisfies Filter<"items">;

  const [items, lessons] = await readDatabaseFacts(
    tx,
    () =>
      itemIds.length > 0
        ? tx.query.items.findMany({
            columns: { id: true },
            where: { ...left, id: { in: [...new Set(itemIds)] }, teamOnly: true },
          })
        : [],
    () =>
      lessonIds.length > 0
        ? tx.query.lessons.findMany({
            columns: { id: true },
            where: {
              ...left,
              id: { in: [...new Set(lessonIds)] },
              ownerId: { isNull: true },
              visibility: "private",
            },
          })
        : [],
  );

  return new Set([...items, ...lessons].map((row) => row.id));
}

export async function loadMistakeReplays<TMistake extends ReplaySource & { id: string }>({
  mistakes,
  tx = db,
  userId,
}: {
  mistakes: readonly TMistake[];
  tx?: TransactionClient;
  userId: string;
}): Promise<Map<string, LoadedReplay | null>> {
  const saved = new Map(
    mistakes.map((mistake) => [mistake.id, readMistakeReplay(mistake.snapshot)]),
  );

  const itemIds = mistakes.flatMap((mistake) => {
    const replay = saved.get(mistake.id);

    if (replay?.kind === "lesson" || (!replay && mistake.stepId)) {
      return [];
    }

    return replay?.kind === "item" ? [replay.item.id] : (mistake.itemId ?? []);
  });

  const stepIds = mistakes.flatMap((mistake) =>
    !saved.get(mistake.id) && mistake.stepId ? [mistake.stepId] : [],
  );

  const lessonIds = [...saved.values()].flatMap((replay) =>
    replay?.kind === "lesson" ? [replay.lesson.lessonId] : [],
  );

  const attemptIds = mistakes.flatMap((mistake) =>
    !saved.get(mistake.id) && mistake.itemId && mistake.attemptId ? [mistake.attemptId] : [],
  );

  const [items, rows, parents, hidden, attempts] = await readDatabaseFacts(
    tx,
    () =>
      itemIds.length > 0
        ? tx.query.items.findMany({
            where: { id: { in: [...new Set(itemIds)] } },
            with: { ...ITEM_IMAGE_INCLUDE.with, ...ITEM_SET_INCLUDE.with },
          })
        : [],
    () => findPlayableStepRows({ stepIds, tx, userId }),
    () =>
      lessonIds.length > 0
        ? tx.query.lessons.findMany({
            columns: { id: true },
            where: { id: { in: [...new Set(lessonIds)] }, ...libraryRowsVisibleTo(userId) },
          })
        : [],
    () => loadHiddenSources({ itemIds, lessonIds, tx, userId }),
    () =>
      attemptIds.length > 0
        ? tx.query.attempts.findMany({
            columns: { answer: true, id: true },
            where: { id: { in: [...attemptIds] }, userId },
          })
        : [],
  );

  const attemptById = new Map(attempts.map((attempt) => [attempt.id, attempt.answer]));
  const itemById = new Map(items.map((item) => [item.id, item]));
  const parentIds = new Set(parents.map((lesson) => lesson.id));
  const lessonReplays = await loadLessonReplays(rows, tx);

  const stepById = new Map(
    [...lessonReplays].map(([stepId, replays]) => [
      stepId,
      replays.map((lesson): LoadedReplay => ({ kind: "lesson", lesson, tutorAvailable: true })),
    ]),
  );

  return new Map(
    mistakes.map((mistake): [string, LoadedReplay | null] => {
      const preserved = saved.get(mistake.id);

      const sourceId =
        preserved?.kind === "lesson"
          ? preserved.lesson.lessonId
          : (preserved?.item.id ?? mistake.itemId);

      if (sourceId && hidden.has(sourceId)) {
        return [mistake.id, null];
      }

      if (preserved?.kind === "lesson") {
        return [
          mistake.id,
          { ...preserved, tutorAvailable: parentIds.has(preserved.lesson.lessonId) },
        ];
      }

      if (!preserved && mistake.stepId) {
        return [
          mistake.id,
          selectOriginalStep({
            candidates: stepById.get(mistake.stepId) ?? [],
            snapshot: mistake.snapshot,
          }),
        ];
      }

      const item = itemById.get(
        preserved?.kind === "item" ? preserved.item.id : (mistake.itemId ?? ""),
      );

      if (item?.retiredAt) {
        return [mistake.id, null];
      }

      if (preserved?.kind === "item") {
        return [mistake.id, { ...preserved, tutorAvailable: item !== undefined }];
      }

      return [
        mistake.id,
        originalItemReplay({
          answer: mistake.attemptId ? attemptById.get(mistake.attemptId) : null,
          item,
          snapshot: mistake.snapshot,
        }),
      ];
    }),
  );
}

/** Existing entries use their own surviving source; retired bank content is never offered. */
export async function loadMistakeReplay({
  mistake,
  tx,
  userId,
}: {
  mistake: ReplaySource;
  tx?: TransactionClient;
  userId: string;
}): Promise<LoadedReplay | null> {
  const id = "original";
  const loaded = await loadMistakeReplays({ mistakes: [{ ...mistake, id }], tx, userId });
  return loaded.get(id) ?? null;
}
