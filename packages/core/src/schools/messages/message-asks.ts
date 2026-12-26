import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { localizedSchema } from "../places/place-schema";

export const MOST_OPTIONS = 6;
export const MAX_OPTION = 60;
export const MAX_WORDS = 2000;

/** The three taps that answer "where is my child". */
export const ABSENCE_ANSWERS = ["sick", "later", "unknown"] as const;
export type AbsenceAnswer = (typeof ABSENCE_ANSWERS)[number];

/** `SchoolMessage.asks`: what a message wants back. Null when it only tells something. */
const messageAsksSchema = z.discriminatedUnion("kind", [
  /** Its words are ours, in every language: no model stands between a school and a missing child. */
  z.object({
    kind: z.literal("absence"),
    /** `again`: they were told the child is at school, and that was wrong. `left`: the child was, and isn't anymore. */
    news: z.enum(["again", "left"]).nullable().default(null),
  }),
  /** The child came in after all, so whoever was told hears that too. */
  z.object({ kind: z.literal("arrived") }),
  /** A device may listen to their child read. Its words are ours too: a family's say rests on them. */
  z.object({ kind: z.literal("readingAloud") }),
  z.object({ kind: z.literal("yesNo") }),
  z.object({ kind: z.literal("signature") }),
  z.object({ kind: z.literal("file") }),
  z.object({ kind: z.literal("choice"), options: z.array(z.string().min(1).max(MAX_OPTION)) }),
  z.object({ kind: z.literal("meeting"), teacherId: uuidSchema() }),
  /** A term's report is there to read, with what each teacher wrote, to put in the family's language. */
  z.object({
    enrollmentId: uuidSchema(),
    kind: z.literal("report"),
    lines: z.array(z.object({ name: localizedSchema, subjectKey: z.string(), words: z.string() })),
    termKey: z.string(),
  }),
  /** How the year ended is there to read. What it says is only on the page, never here. */
  z.object({
    enrollmentId: uuidSchema(),
    /** They were told once, and it was put right since. */
    isAgain: z.boolean(),
    kind: z.literal("year"),
    /** The hour it was shared for, which is a new one each time it's put right. */
    sharedAt: z.iso.datetime(),
  }),
]);
export type MessageAsks = z.output<typeof messageAsksSchema>;

export function readAsks(stored: unknown): MessageAsks | null {
  return messageAsksSchema.nullable().parse(stored ?? null);
}

/** Kinds about how a child is doing, which are only for an adult who may see them. */
export const MARKS_KINDS = ["report", "year"] as const satisfies MessageAsks["kind"][];

export function showsMarks(stored: unknown): boolean {
  const kind = readAsks(stored)?.kind;
  return MARKS_KINDS.some((one) => one === kind);
}

const ASKS_BACK = new Set<MessageAsks["kind"]>([
  "absence",
  "choice",
  "file",
  "meeting",
  "signature",
  "yesNo",
]);

/** Whether it waits for an answer, and doesn't only tell something. */
export function asksBack(asks: MessageAsks | null): asks is MessageAsks {
  return asks !== null && ASKS_BACK.has(asks.kind);
}

/** `MessageDelivery.answer`. A choice is its place in the options, so it's the same in every language. */
const messageAnswerSchema = z.object({
  /** `sick`, `later` or `unknown`, `yes` or `no`, `signed`, `file`, or an option's place. */
  choice: z.string().max(MAX_OPTION).nullable(),
  /** The photos and papers they sent back, in the order they came, by their private paths. */
  papers: z.array(z.string()).default([]),
  /** Their own voice, kept for the office when it wasn't clear. By its private path. */
  voice: z.string().nullable().default(null),
  /** Sealed: what they wrote or said. */
  words: z.string().nullable(),
});
export type MessageAnswer = z.output<typeof messageAnswerSchema>;

export function readAnswer(stored: unknown): MessageAnswer | null {
  return messageAnswerSchema.nullable().parse(stored ?? null);
}

/** What goes with the words and is translated with them: the answers it offers, or each teacher's comment. */
export function listOptions(asks: MessageAsks | null): string[] {
  if (asks?.kind === "choice") {
    return asks.options;
  }

  return asks?.kind === "report" ? asks.lines.map(({ words }) => words) : [];
}

const CHOICES: Partial<Record<MessageAsks["kind"], readonly string[]>> = {
  absence: ABSENCE_ANSWERS,
  file: ["file"],
  signature: ["signed"],
  yesNo: ["yes", "no"],
};

/** What someone may tap for each kind. A message that asks nothing takes only words. */
export function listChoices(asks: MessageAsks | null): readonly string[] {
  if (asks?.kind === "choice") {
    return asks.options.map((_, index) => String(index));
  }

  return (asks && CHOICES[asks.kind]) ?? [];
}

const textSchema = z.object({ options: z.array(z.string()).default([]), words: z.string() });
export type MessageText = z.output<typeof textSchema>;

/** `SchoolMessage.translations`, by language. */
export function readTranslations(stored: unknown): Partial<Record<string, MessageText>> {
  return z.record(z.string(), textSchema).parse(stored ?? {});
}
