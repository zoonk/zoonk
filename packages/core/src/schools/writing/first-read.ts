import "server-only";
import { type StudentWritingSchema } from "@zoonk/ai/tasks/schools/read-student-writing";
import { countWords } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { createWritingQuoteLookup } from "../../exams/essays/_utils/writing-quotes";
import { seal, unseal } from "../access/seal";
import { type RubricRow } from "../work/assignment-content";
import { type Span, levelSchema, spanSchema } from "./writing-points";

/** Less than this says too little for anyone to stand behind a reading of it. */
const FEWEST_WORDS = 20;
const NO_WORD = "[?]";
/** One word in so many that nobody could read, and the rest is a guess too. */
const MOST_UNREADABLE = 0.1;

const saidSchema = z.object({ note: z.string(), reasons: z.record(z.string(), z.string()) });

/** `Work.firstRead` of a text. */
const storedSchema = z.object({
  /** False when a teacher should read this one with nothing suggested. */
  isSure: z.boolean(),
  kind: z.literal("writing"),
  model: z.string().nullable(),
  points: z.array(z.object({ id: uuidSchema(), level: levelSchema, span: spanSchema.nullable() })),
  /** Sealed: its words are about the student's. */
  said: z.string(),
});

type StoredRead = z.infer<typeof storedSchema>;

export type FirstRead = {
  isSure: boolean;
  note: string;
  points: { id: string; level: number; reason: string; span: Span | null }[];
};

/** Whether a text can be asked about at all, before anything is spent on it. */
export function isReadable(text: string): boolean {
  const words = countWords(text);
  const unreadable = text.split(NO_WORD).length - 1;
  return words >= FEWEST_WORDS && unreadable / words <= MOST_UNREADABLE;
}

function toStored({ isSure, model, note, points }: FirstRead & { model: string | null }) {
  const reasons = Object.fromEntries(points.map(({ id, reason }) => [id, reason]));

  return {
    isSure,
    kind: "writing",
    model,
    points: points.map(({ id, level, span }) => ({ id, level, span })),
    said: seal(JSON.stringify({ note, reasons })),
  } satisfies StoredRead;
}

/** Kept when no model should be asked, or one said it couldn't tell. */
export function toUnsureRead(model: string | null): StoredRead {
  return toStored({ isSure: false, model, note: "", points: [] });
}

/**
 * What a model said, kept only where the text bears it out: each point of the rubric once, and every passage
 * it names really there. One it made up leaves the whole text to the teacher, and so does a reading that
 * shows a passage for fewer than half its points.
 */
export function toStoredRead({
  model,
  read,
  rubric,
  text,
}: {
  model: string | null;
  read: StudentWritingSchema;
  rubric: readonly RubricRow[];
  text: string;
}): StoredRead {
  const { locate } = createWritingQuoteLookup(text);
  const note = read.note.trim();

  const points = rubric.flatMap(({ id }) => {
    const [point, again] = read.points.filter((one) => one.id === id);
    const reason = point?.reason.trim();
    const span = point ? locate(point.quote) : null;
    const isMadeUp = Boolean(point?.quote) && span === null;
    return point && !again && reason && !isMadeUp ? [{ id, level: point.level, reason, span }] : [];
  });

  const shown = points.filter(({ span }) => span !== null);

  const isSure =
    read.canRead &&
    note !== "" &&
    points.length === rubric.length &&
    shown.length * 2 >= rubric.length;

  return isSure ? toStored({ isSure, model, note, points }) : toUnsureRead(model);
}

/** Null for a text nobody read first, or for another kind of work. */
export function readFirstRead(work: { firstRead: unknown }): FirstRead | null {
  const { data } = storedSchema.safeParse(work.firstRead);

  if (!data) {
    return null;
  }

  const { note, reasons } = saidSchema.parse(JSON.parse(unseal(data.said)));

  return {
    isSure: data.isSure,
    note,
    points: data.points.map((point) => ({ ...point, reason: reasons[point.id] ?? "" })),
  };
}
