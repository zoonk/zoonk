import { db, foundRow } from "@zoonk/db";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import { completeLibraryLesson } from "../../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../../lesson-player/start-library-lesson";
import {
  type PlayFields,
  type PlayedSet,
  playFieldsSchema,
} from "../../library/instruments/play-contract";
import { parseStepContent } from "../../library/steps/contract/step-contract";
import { readBlockPayload } from "../../sessions/block-payload";
import { finishStudyBlock } from "../../sessions/finish-study-block";

const timeZone = "UTC";

/** What a device sends for a set it heard: every part, each as well as `heard` says. */
export function playedAll(
  fields: PlayFields,
  { heard = 1, listened = true }: { heard?: number; listened?: boolean } = {},
): PlayedSet {
  return {
    listened,
    parts: fields.parts.map(({ key, steps, tempo, times }) => {
      const sequence = Array.from({ length: times }, () => steps).flat();

      return {
        key,
        marks: sequence.map(({ sound }, index) => {
          if (sound.kind === "rest") {
            return "rest";
          }

          if (!listened) {
            return "along";
          }

          return index < Math.round(sequence.length * heard) ? "heard" : "missed";
        }),
        tempo,
      };
    }),
  };
}

export async function findLessonSet(lessonId: string) {
  const step = foundRow(
    await db.query.steps.findFirst({
      where: { kind: "activity", lessonId, retiredAt: { isNull: true } },
    }),
  );

  const content = parseStepContent("activity", step.content);
  return { fields: playFieldsSchema.parse(content.fields), stepId: step.id };
}

export async function openLesson(lessonId: string, studySessionId?: string): Promise<string> {
  const started = await startLibraryLesson({ input: { studySessionId, timeZone }, lessonId });

  if (started.status !== "started") {
    throw new Error(`Expected a started lesson, got ${started.status}`);
  }

  return started.run.runId;
}

export function sendSet({
  attemptId,
  played,
  retryRound,
  runId,
  stepId,
}: {
  attemptId?: string;
  played: PlayedSet;
  retryRound?: number;
  runId: string;
  stepId: string;
}) {
  return checkLessonStep({
    input: {
      answer: { answer: { kind: "played", ...played }, kind: "activity" },
      attemptId,
      durationMs: 60_000,
      retryRound,
      runId,
      timeZone,
    },
    stepId,
  });
}

/** Plays a lesson from start to end, its set as well as `heard` says. */
export async function playInstrumentLesson({
  heard,
  lessonId,
  sessionId,
}: {
  heard?: number;
  lessonId: string;
  sessionId?: string;
}) {
  const { fields, stepId } = await findLessonSet(lessonId);
  const runId = await openLesson(lessonId, sessionId);
  await sendSet({ played: playedAll(fields, { heard }), runId, stepId });
  return completeLibraryLesson({ input: { runId, timeZone }, lessonId });
}

/** Finishes a lesson as an app that can't show its set does: on without it. */
export async function goPastInstrumentLesson(lessonId: string) {
  const { stepId } = await findLessonSet(lessonId);
  const runId = await openLesson(lessonId);

  return completeLibraryLesson({
    input: { runId, timeZone, unplayableStepIds: [stepId] },
    lessonId,
  });
}

export async function findPlaySet(blockId: string): Promise<PlayFields> {
  const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));
  const { play } = readBlockPayload(block);

  if (!play) {
    throw new Error(`Block ${blockId} holds no set`);
  }

  return play;
}

export function finishSet({
  blockId,
  played,
  sessionId,
}: {
  blockId: string;
  played?: PlayedSet;
  sessionId: string;
}) {
  return finishStudyBlock({ blockId, input: { played, timeZone }, sessionId });
}
