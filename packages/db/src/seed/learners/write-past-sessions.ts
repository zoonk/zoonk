import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type JsonObject } from "@zoonk/utils/json";
import { type StudyBlockKind, eq, foundRow, matching, tables } from "../../index";
import { localTimeFields } from "../_utils/dates";
import { seedId } from "../_utils/seed-id";
import { type LearnerScope, scopeDay } from "./write-goal";
import { type HistoryEvent, type StudyDay, getBrainPower, listStudyDays } from "./write-history";

const SECONDS_PER_MINUTE = 60;

export type PastCheckpoint = {
  blockId: string;
  completedAt: Date;
  correct: number;
  kind: "boss" | "mock";
  localDate: Date;
  planItemId: string | null;
  sessionId: string;
  startedAt: Date;
  total: number;
};

/**
 * Core picks past bosses' and mocks' questions once the plan is made; `settle` fixes a block's
 * ledger result when the questions it got aren't the `total` its history gives.
 */
export type SeededPast = {
  checkpoints: PastCheckpoint[];
  settle: (checkpoint: PastCheckpoint, result: PastResult) => Promise<PastCheckpoint>;
};

function toBlockMinutes(seconds: number): number {
  return Math.max(1, Math.round(seconds / SECONDS_PER_MINUTE));
}

function pastSessionId(scope: LearnerScope, day: number): string {
  return seedId(`learner:${scope.learner.key}:session:past:${day}`);
}

function pastBlockId(scope: LearnerScope, { day, position }: { day: number; position: number }) {
  return seedId(`learner:${scope.learner.key}:session:past:${day}:block:${position}`);
}

function toBlock(event: HistoryEvent): {
  kind: StudyBlockKind;
  lessonId: string | null;
  payload: JsonObject;
} {
  const { chapterId = null, lessonId = null, planItemId = null } = event.contentIds;
  const title = event.title || null;

  if (event.kind === "lesson") {
    return { kind: "learn", lessonId, payload: { chapterId, title } };
  }

  if (event.kind === "review") {
    return { kind: "review", lessonId: null, payload: { title } };
  }

  if (event.kind !== "mock" && event.kind !== "checkpoint") {
    return { kind: "practice", lessonId: null, payload: { title } };
  }

  const mock = event.kind === "mock";

  return {
    kind: "checkpoint",
    lessonId: null,
    payload: {
      checkpoint: {
        kind: mock ? "weekly" : "boss",
        mock,
        passMark: 0,
        rematch: false,
        timeLimitMinutes: null,
      },
      planItemId,
      title,
    },
  };
}

function toPastCheckpoint(
  scope: LearnerScope,
  {
    block,
    day,
    event,
  }: { block: { id: string; sessionId: string }; day: number; event: TimedEvent },
): PastCheckpoint[] {
  if (event.kind !== "mock" && event.kind !== "checkpoint") {
    return [];
  }

  return [
    {
      blockId: block.id,
      completedAt: event.endedAt,
      correct: event.correct,
      kind: event.kind === "mock" ? "mock" : "boss",
      localDate: scopeDay(scope, day),
      planItemId: event.contentIds.planItemId ?? null,
      sessionId: block.sessionId,
      startedAt: event.startedAt,
      total: event.correct + event.incorrect,
    },
  ];
}

type TimedEvent = HistoryEvent & { endedAt: Date; startedAt: Date };

function timeEvents(events: readonly HistoryEvent[]): TimedEvent[] {
  return events.flatMap((event) =>
    event.endedAt
      ? [
          {
            ...event,
            endedAt: event.endedAt,
            startedAt: new Date(event.endedAt.getTime() - event.seconds * MS_PER_SECOND),
          },
        ]
      : [],
  );
}

async function writeStudyDay(
  scope: LearnerScope,
  { day, events, goalId }: StudyDay & { goalId: string },
): Promise<PastCheckpoint[]> {
  const { db, userId } = scope;
  const timed = timeEvents(events);
  const first = timed[0];

  if (!first) {
    return [];
  }

  const sessionId = pastSessionId(scope, day);

  const blocks = timed.map((event, position) => ({
    ...toBlock(event),
    brainPower: getBrainPower(event.kind),
    completedAt: event.endedAt,
    createdAt: event.startedAt,
    estimatedMinutes: toBlockMinutes(event.seconds),
    finishedOn: scopeDay(scope, day),
    id: pastBlockId(scope, { day, position }),
    position,
    sessionId,
    startedAt: event.startedAt,
    status: "completed" as const,
  }));

  await db
    .insert(tables.studySessions)
    .values({
      createdAt: first.startedAt,
      goalId,
      id: sessionId,
      localDate: scopeDay(scope, day),
      missions: { picks: [], version: 1 },
      userId,
    });

  if (blocks.length > 0) {
    await db.insert(tables.studySessionBlocks).values(blocks);
  }

  return blocks.flatMap((block, position) => {
    const event = timed[position];
    return event ? toPastCheckpoint(scope, { block, day, event }) : [];
  });
}

/** `minutes` defaults to the time it took. */
export type PastResult = { correct: number; minutes?: number; seconds: number; total: number };

async function settleCheckpoint(
  scope: LearnerScope,
  checkpoint: PastCheckpoint,
  { correct, minutes, seconds, total }: PastResult,
): Promise<PastCheckpoint> {
  const { learner, db, userId } = scope;
  const completedAt = new Date(checkpoint.startedAt.getTime() + seconds * MS_PER_SECOND);
  const settled = { ...checkpoint, completedAt, correct, total };

  if (
    correct === checkpoint.correct &&
    total === checkpoint.total &&
    completedAt.getTime() === checkpoint.completedAt.getTime()
  ) {
    return settled;
  }

  await Promise.all([
    db
      .update(tables.learningEvents)
      .set({
        correctAnswers: correct,
        endedAt: completedAt,
        incorrectAnswers: total - correct,
        seconds,
        ...localTimeFields(completedAt, learner.timeZone),
      })
      .where(
        matching.learningEvents({
          endedAt: { eq: checkpoint.completedAt },
          kind: checkpoint.kind === "mock" ? "mock" : "checkpoint",
          userId,
        }),
      ),
    db
      .update(tables.studySessionBlocks)
      .set({ completedAt, estimatedMinutes: minutes ?? toBlockMinutes(seconds) })
      .where(eq(tables.studySessionBlocks.id, checkpoint.blockId))
      .returning({ id: tables.studySessionBlocks.id })
      .then(foundRow),
  ]);

  const rows = await db.query.learningEvents.findMany({
    where: { localDate: { eq: checkpoint.localDate }, userId },
  });

  const addUp = (pick: (row: (typeof rows)[number]) => number) =>
    rows.reduce((sum, row) => sum + pick(row), 0);

  const right = addUp((row) => row.correctAnswers);
  const wrong = addUp((row) => row.incorrectAnswers);

  await db
    .update(tables.dailyProgress)
    .set({
      correctAnswers: right,
      incorrectAnswers: wrong,
      timeSpentSeconds: addUp((row) => row.seconds),
    })
    .where(matching.dailyProgress({ date: { eq: checkpoint.localDate }, userId }))
    .returning({ id: tables.dailyProgress.id })
    .then(foundRow);

  return settled;
}

/** Run `clearSessions` first. */
export async function writePastSessions(scope: LearnerScope, goalId: string): Promise<SeededPast> {
  const days = await Promise.all(
    listStudyDays(scope).map((day) => writeStudyDay(scope, { ...day, goalId })),
  );

  return {
    checkpoints: days.flat(),
    settle: (checkpoint, result) => settleCheckpoint(scope, checkpoint, result),
  };
}
