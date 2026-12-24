import "server-only";
import { DbNull } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { advanceLessonPlace } from "../../lesson-player/_utils/advance-lesson-place";
import { getStepQuestion } from "../../lesson-player/_utils/step-question";
import { getStepSampleAnswer } from "../../lesson-player/_utils/step-sample-answer";
import { type LessonPlace, lessonPlaceSchema } from "../../lesson-player/lesson-place-contract";
import { defineOwnChange } from "../access/define-teams-capability";
import { systemDb } from "../access/system-db";
import { notThere } from "../access/teams-answer";
import { findKeepGoing } from "../library/find-keep-going";
import { finishWork } from "../work/finish-work";
import { keepText } from "../work/texts";
import { WORK_NEEDS } from "../work/work-facts";
import { type PartTally, reachesMark, tallyPart } from "./_utils/finish-part";
import { type LoadedLesson, loadToPlay } from "./_utils/given-content";
import { toLessonWords } from "./_utils/lesson-words";
import { readSavedAnswer } from "./_utils/own-answers";
import { type HeldPart, countTime, readPlace, readRound } from "./_utils/own-part";
import { toJson } from "./_utils/to-json";
import { type GivenLesson, type OpenedLesson, isLeft, isStrict } from "./given";
import { inRound, openForChange } from "./play-lesson";
import { holdOpenedPart } from "./start-course";

const PASS_EVERYTHING = 100;

const finishedSchema = z.object({
  /** Once a course of zoonk.com's is done: where it goes on, on their own Zoonk. */
  keepGoing: z.object({ chapterId: uuidSchema().nullable(), courseId: uuidSchema() }).nullable(),
  /** What they got wrong the first time, with the lesson's own answer. Theirs alone. */
  missed: z.array(z.object({ answer: z.string().nullable(), question: z.string() })),
  /** The course's next lesson they haven't done. */
  next: z.object({ id: uuidSchema(), minutes: z.int(), title: z.string() }).nullable(),
  /** Of a check. Null for a lesson. */
  passed: z.boolean().nullable(),
  proofId: uuidSchema().nullable(),
  right: z.int(),
  /** What the course still asks for besides lessons, in order. Empty with no `next`: it's done. */
  waitsFor: z.array(z.enum(WORK_NEEDS)),
  wrong: z.int(),
});

export type FinishedLesson = z.output<typeof finishedSchema>;

/** Their last place comes with the finish, since the save of it may have been lost. */
function withPlace(held: HeldPart, place: LessonPlace | undefined, loaded: LoadedLesson): HeldPart {
  const earlier = readPlace(held.part);

  const next =
    place &&
    advanceLessonPlace({ place, places: earlier ? [earlier] : [], steps: loaded.screens.rows });

  return next ? { ...held, part: { ...held.part, place: toJson(next) } } : held;
}

function listMissed({ answers }: HeldPart, { lesson }: LoadedLesson) {
  const first = new Map(
    answers.toReversed().map((row) => [row.stepId, readSavedAnswer(row).verdict] as const),
  );

  return lesson.steps.flatMap((step) => {
    const question = first.get(step.id) === "wrong" ? getStepQuestion(step) : null;
    return question ? [{ answer: getStepSampleAnswer(step), question }] : [];
  });
}

function findNext(lessons: readonly GivenLesson[], done: GivenLesson) {
  const at = lessons.findIndex(({ id }) => id === done.id);
  const others = [...lessons.slice(at + 1), ...lessons.slice(0, at)];
  return others.find((lesson) => isLeft(lesson)) ?? null;
}

/** Whoever was done before this lesson, by practicing, still goes on with what they missed. */
function endsCourse(answer: { status: string } | null, work: OpenedLesson["work"]): boolean {
  return answer?.status === "done" && work?.doneOn === null;
}

/** Only once their whole course is done, which a work knows and an open course doesn't. */
async function whereNext(
  { actor: { userId }, db, tx }: Parameters<typeof openForChange>[0],
  {
    answer,
    now,
    opened: { language, training, work },
    ...lesson
  }: {
    answer: { status: string } | null;
    next: GivenLesson | null;
    now: Date;
    opened: OpenedLesson;
    passed: boolean | null;
  },
) {
  const isDone = work ? answer?.status === "done" : lesson.passed !== false && lesson.next === null;

  return isDone
    ? findKeepGoing({ db, tx }, { language, now, trainingId: training.id, userId })
    : null;
}

/**
 * Ends a lesson once, whoever says it twice. A check under its mark starts another go. The work it's part of
 * hears of it in the same write, and nothing of how it went.
 */
export const finishLesson = defineOwnChange({
  input: z.strictObject({
    ...inRound,
    place: lessonPlaceSchema.optional(),
    skippedWritingStepIds: z.array(uuidSchema()).optional(),
  }),
  load: loadToPlay,
  name: "finishLesson",
  /** Null while an answer they gave never arrived, so the lesson goes back to it. */
  output: z.object({ finished: finishedSchema.nullable() }),
  run: async (
    { loaded, now, ...asking },
    { place, round, skippedWritingStepIds, version, ...named },
  ) => {
    const { actor, db, tx } = asking;
    const { organizationId } = actor;
    const opened = await openForChange(asking, { ...named, version });
    const { lesson, lessons, training, work } = opened;

    if (!loaded) {
      return notThere();
    }

    const current = await holdOpenedPart({ actor, db, now, opened, tx, version });

    // The answer to their last finish may have been lost after a check that wasn't enough.
    const isRepeat = current.part.doneAt !== null || round <= current.part.tries;

    const held = isRepeat
      ? { ...current, answers: await readRound(db, { partId: current.part.id, round }) }
      : withPlace(current, place, loaded);

    const strict = isStrict(opened);
    const played = { ...held, isStrict: strict, loaded, skippedWritingStepIds };
    const tally: PartTally | null = tallyPart({ ...played, isRepeat });

    if (!tally) {
      return { finished: null };
    }

    const passed = lesson.isCheck ? reachesMark(tally, training.mark ?? PASS_EVERYTHING) : null;

    if (!isRepeat) {
      const system = systemDb(tx, organizationId);

      const textHash = await keepText(system, {
        kind: "lesson",
        language: loaded.lesson.language,
        title: loaded.lesson.title,
        words: toLessonWords(loaded.lesson),
      });

      await db.teamsOwnPart.updateMany({
        data: {
          ...countTime(held.part, { isLeaving: true, now }),
          textHash,
          ...(passed === false
            ? { place: DbNull, tries: held.part.tries + 1 }
            : { doneAt: now, place: held.part.place ?? DbNull }),
        },
        where: { id: held.part.id },
      });
    }

    const answer = work
      ? await finishWork(tx, {
          facts: passed === null || isRepeat ? {} : { check: { passed } },
          now,
          organizationId,
          workId: work.id,
        })
      : null;

    const next = findNext(lessons, lesson);
    const keepGoing = await whereNext(asking, { answer, next, now, opened, passed });

    return {
      finished: {
        keepGoing,
        missed: listMissed(held, loaded),
        next: endsCourse(answer, work) ? null : next,
        passed,
        proofId: answer?.status === "done" ? answer.proofId : null,
        right: tally.right,
        waitsFor: answer?.status === "open" ? answer.waitsFor : [],
        wrong: tally.wrong,
      },
    };
  },
});
