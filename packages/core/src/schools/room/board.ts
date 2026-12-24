import "server-only";
import { randomUUID } from "node:crypto";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { digestSecret } from "../access/seal";
import { toDay } from "../day/day-date";
import { toInstant } from "../day/school-time";
import { deriveCode } from "../keys/derive-key";
import { toJson } from "../work/to-json";
import { CARD_LETTERS, MOST_TEAMS } from "./room-answers";
import { type RoomQuestionView, listAsked, openRoomSet, showToRoom } from "./room-set";

/** A teacher who forgets it leaves nothing on the wall for the next class. */
const SHOWN_FOR_MS = MS_PER_HOUR;
const MOST_IN_A_ROOM = 200;
const MOST_QUESTIONS = 16;
const MOST_SEALED = 200_000;

const countSchema = z.int().min(0).max(MOST_IN_A_ROOM);

const raceSchema = z.strictObject({
  /** How far each table is, from 0 to 1. */
  teams: z.array(z.number().min(0).max(1)).max(MOST_TEAMS),
});

const answerSchema = z.strictObject({
  /** How many chose each. Null in a race, where nobody counts. */
  bars: z.array(countSchema).max(CARD_LETTERS.length).nullable(),
  right: z
    .int()
    .min(0)
    .max(CARD_LETTERS.length - 1),
});

/** `ClassSession.board`: what's on the wall, with no name, no score and nothing that gives an answer away. */
const boardSchema = z.object({
  /** Null until the teacher shows it. */
  answer: answerSchema.nullable(),
  /** How many have answered, of how many here. */
  answered: countSchema,
  at: z.int().min(0),
  className: z.string(),
  length: z.int().min(1),
  of: countSchema,
  /** Null at the end of a race. */
  question: z.custom<RoomQuestionView>().nullable(),
  race: raceSchema.nullable(),
  /** Goes up with each change, so an older one that arrives late is dropped. */
  turn: z.int(),
  until: z.int(),
});

const turnSchema = z.object({ turn: z.int() });

export type RoomBoard = z.infer<typeof boardSchema>;

/** It's this class's, for the day: tomorrow another code opens it. */
async function findBoardKey({
  classId,
  db,
  endsAt,
  now,
}: {
  classId: string;
  db: SchoolsDb;
  endsAt: Date;
  now: Date;
}): Promise<string> {
  const live = { classId, endsAt: { gt: now }, kind: "board" as const, stoppedAt: null };
  const there = await db.schoolKey.findFirst({ orderBy: { createdAt: "asc" }, where: live });

  if (there) {
    return deriveCode(there);
  }

  const id = randomUUID();
  const code = deriveCode({ id, kind: "board" });

  await db.schoolKey.createMany({
    data: { classId, digest: digestBoardCode(code), endsAt, id, kind: "board" },
    skipDuplicates: true,
  });

  // Two codes can come out the same, so this asks for whichever is there now.
  const made = await db.schoolKey.findFirst({ orderBy: { createdAt: "asc" }, where: live });
  return made ? deriveCode(made) : refuse("tryAgain");
}

export function digestBoardCode(code: string): string {
  return digestSecret(`board:${code}`);
}

/** The code a projector's computer follows a class's board with, today. */
export const openBoard = defineSchoolChange({
  area: "teaching",
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  isPassing: true,
  name: "openBoard",
  output: z.object({ code: z.string() }),
  run: async ({ db, now, school: { timeZone }, target }) => {
    const { classId } = target;

    if (!classId) {
      return refuse("notThere");
    }

    const tomorrow = addIsoDays({ day: toDay(getSchoolDay({ now, timeZone })), days: 1 });
    const endsAt = toInstant({ day: tomorrow, time: "00:00", timeZone });
    const code = await findBoardKey({ classId, db, endsAt, now });
    return { after: {}, before: null, output: { code } };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

const shownSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    at: z.int().min(0).max(MOST_QUESTIONS),
    kind: z.literal("question"),
    length: z.int().min(1).max(MOST_QUESTIONS),
    questionId: uuidSchema(),
    race: raceSchema.nullable(),
    sealed: z.string().max(MOST_SEALED),
  }),
  z.strictObject({ kind: z.literal("count") }),
  z.strictObject({ answer: answerSchema, kind: z.literal("answer"), race: raceSchema.nullable() }),
  z.strictObject({ kind: z.literal("finish"), race: raceSchema }),
  z.strictObject({ kind: z.literal("nothing") }),
]);

const showOnBoardInput = z.strictObject({
  answered: countSchema,
  classSubjectId: uuidSchema(),
  of: countSchema,
  shown: shownSchema,
  turn: z.int().positive(),
});

export type ShowOnBoard = z.input<typeof showOnBoardInput>;

type Shown = z.output<typeof shownSchema>;

function findQuestion({
  classSubjectId,
  questionId,
  sealed,
}: {
  classSubjectId: string;
  questionId: string;
  sealed: string;
}) {
  const set = openRoomSet(sealed);

  const asked =
    set?.classSubjectId === classSubjectId
      ? listAsked(set).find(({ question }) => question.id === questionId)
      : null;

  return asked ? showToRoom(asked) : null;
}

/** What changes on the wall. A count or an answer is about the question that's there. */
function change({
  question,
  shown,
  was,
}: {
  question: RoomQuestionView | null;
  shown: Exclude<Shown, { kind: "nothing" }>;
  was: RoomBoard | null;
}): Pick<RoomBoard, "answer" | "at" | "length" | "question" | "race"> | null {
  if (shown.kind === "question") {
    const { at, length, race } = shown;
    return question && { answer: null, at, length, question, race };
  }

  if (!was) {
    return null;
  }

  if (shown.kind === "answer") {
    return { ...was, answer: shown.answer, race: shown.race };
  }

  return shown.kind === "finish" ? { ...was, answer: null, question: null, race: shown.race } : was;
}

/** Puts something on the class's board, or changes it: what the teacher's phone says, as it happens. */
export const showOnBoard = defineSchoolChange({
  area: "teaching",
  input: showOnBoardInput,
  isPassing: true,
  load: async ({ classSubjectId, shown }) =>
    shown.kind === "question" ? findQuestion({ ...shown, classSubjectId }) : null,
  name: "showOnBoard",
  output: z.object({}),
  run: async (
    { db, loaded: question, now, school: { timeZone }, target },
    { answered, classSubjectId, of, shown, turn },
  ) => {
    const nothing = { after: {}, before: null, output: {} };
    const day = getSchoolDay({ now, timeZone });
    const place = { classSubjectId, day, gradeKey: null, slot: 1 };

    await db.classSession.createMany({ data: place, skipDuplicates: true });

    const { id } = await db.classSession.findFirstOrThrow({ select: { id: true }, where: place });
    await db.$queryRaw`SELECT id FROM class_sessions WHERE id = ${id}::uuid FOR UPDATE`;
    const { board } = await db.classSession.findUniqueOrThrow({ where: { id } });

    // A slow line can bring an older one last.
    if (turn <= (turnSchema.safeParse(board).data?.turn ?? 0)) {
      return nothing;
    }

    const was = readBoardJson(board);

    if (shown.kind === "nothing") {
      await db.classSession.update({ data: { board: toJson({ turn }) }, where: { id } });
      return nothing;
    }

    const next = change({ question, shown, was });

    if (!next) {
      return refuse("notThere");
    }

    const { name } = await db.schoolClass.findUniqueOrThrow({
      select: { name: true },
      where: { id: target.classId ?? "" },
    });

    await db.classSession.update({
      data: {
        board: toJson({
          ...next,
          answered,
          className: name,
          of,
          turn,
          until: now.getTime() + SHOWN_FOR_MS,
        } satisfies RoomBoard),
      },
      where: { id },
    });

    return nothing;
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

export function readBoardJson(board: unknown): RoomBoard | null {
  return boardSchema.safeParse(board).data ?? null;
}
