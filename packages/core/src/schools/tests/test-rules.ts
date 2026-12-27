import { MS_PER_SECOND } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const TEST_WAYS = ["paper", "screens", "cards"] as const;
export type TestWay = (typeof TEST_WAYS)[number];

/** An hour of the school's clock. */
export const timeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u);

export const MOST_VERSIONS = 4;
/** An official exam asks up to 54 in one subject. */
export const MOST_QUESTIONS = 60;
export const MOST_TRIES = 3;
export const MOST_MINUTES = 300;
/** Questions a model writes for one test, whether the teacher takes them or not. */
export const MOST_WRITTEN = 10;
/** A screen of the bank's questions, and as many more each time somebody asks. */
export const QUESTIONS_AT_ONCE = 12;
/** As many as a room is asked at once. */
export const MOST_WITH_CARDS = 16;
const BEAT_SECONDS = 20;
/** How often a page with a test open says it's there. */
export const BEAT_MS = BEAT_SECONDS * MS_PER_SECOND;

/** The version with fewer questions. The others are A to D, so it never reads as one of them. */
export const SHORT_VERSION = "S";

const fitSchema = z.object({ isLarge: z.boolean(), isShort: z.boolean() });

export const sheetSchema = z.object({
  /** Null for one printed with no name, for whoever has none. */
  enrollmentId: uuidSchema().nullable(),
  isLarge: z.boolean(),
  /** What its printed code says, below 2 ** 24. */
  number: z.int().min(1),
  variant: z.string(),
});

export type TestSheet = z.infer<typeof sheetSchema>;

/** The official exam a test was drafted from. */
export const madeFromExamSchema = z.object({
  /** Set for one learners prepare for on Zoonk, whose own questions it asks. */
  examBlueprintId: uuidSchema().nullable(),
  /** The list of what it asks, by the publisher's id. Null for one whose notice says it. */
  framework: z.string().nullable(),
  /** Whose paper it is. The class may have other grades since. */
  gradeKey: z.string(),
  name: z.string(),
  /** How many the real one asks. */
  questions: z.int().min(1),
});

/** `Assignment.rules` of a test. */
const testRulesSchema = z.object({
  exam: madeFromExamSchema.nullable().default(null),
  /** What students need changed to show what they know, by enrollment. */
  fit: z.record(z.string(), fitSchema).default({}),
  /** Keys that were wrong, by question, with when everyone got the points. */
  fixed: z
    .array(
      z.object({
        at: z.iso.datetime(),
        /** Us or the office, when it was their question and its teacher hears of it from them. */
        by: z.enum(["office", "teacher", "zoonk"]),
        questionId: uuidSchema(),
      }),
    )
    .default([]),
  /**
   * Keys of ours that we found wrong once the test's term was closed. Nothing changed: its teacher sees whose
   * mark would move, and someone above them decides.
   */
  found: z
    .array(
      z.object({
        at: z.iso.datetime(),
        questionId: uuidSchema(),
        /** As `fixKey` takes it. */
        right: z.int().min(0).nullable(),
      }),
    )
    .default([]),
  /** The year's first: it says where to start and is never a mark. */
  isFirst: z.boolean().default(false),
  /** On screens, open from its first day to a later one, so what anyone got waits until it closes. */
  isOverDays: z.boolean().default(false),
  /** How hard each question of the year's first test is, which decides what a screen asks next. */
  levels: z.record(z.string(), z.int()).default({}),
  /** Null for as long as they need. */
  minutes: z.int().min(1).max(MOST_MINUTES).nullable().default(null),
  /** The test many classes take that this class's is a copy of, on the days in `window`. Null for any other. */
  round: z
    .object({
      /** The town's or the school's office, which alone changes what it asks. */
      ownerId: uuidSchema(),
      roundId: uuidSchema(),
      /** Keys its teacher says are wrong, for the office to see, as `fixKey` takes them, and when. */
      saysWrong: z
        .array(
          z.object({
            at: z.iso.datetime(),
            questionId: uuidSchema(),
            right: z.int().min(0).nullable(),
          }),
        )
        .default([]),
    })
    .nullable()
    .default(null),
  /** Whose sheet is whose and which version each one gets, from the moment it's given. */
  sheets: z.array(sheetSchema).default([]),
  tries: z.int().min(1).max(MOST_TRIES).default(1),
  versions: z.int().min(1).max(MOST_VERSIONS).default(2),
  way: z.enum(TEST_WAYS).default("paper"),
  /** The first and last day of a test many classes take, both included. The class's own hours fall inside. */
  window: z.object({ firstDay: z.iso.date(), lastDay: z.iso.date() }).nullable().default(null),
  /** How many questions a model was asked to write for it. */
  written: z.int().min(0).default(0),
});

export type TestRules = z.infer<typeof testRulesSchema>;

/** The year's first test on a screen asks each student what their last answer calls for: a short one already. */
export function picksItself({ isFirst, way }: Pick<TestRules, "isFirst" | "way">): boolean {
  return isFirst && way === "screens";
}

/** Whether what a class's copy asks is still its office's to change: this school's own, or the town's it's in now. */
export function isKeptByOffice({
  rules: { round },
  school: { id, parentId },
}: {
  rules: Pick<TestRules, "round">;
  school: { id: string; parentId: string | null };
}): boolean {
  return round !== null && (round.ownerId === id || round.ownerId === parentId);
}

export function readTestRules(rules: unknown): TestRules {
  return testRulesSchema.parse(rules);
}

/**
 * Which test a change was about, as the history says it. A newcomer's first test has their name in its title, and the
 * history names a student only by id.
 */
export function sayWhichTest({
  enrollmentIds,
  rules,
  title,
}: {
  enrollmentIds: readonly string[];
  rules: unknown;
  title: string | null;
}): { enrollmentId: string } | { title: string | null } {
  const [enrollmentId] = enrollmentIds;
  return enrollmentId && readTestRules(rules).isFirst ? { enrollmentId } : { title };
}

/** Sheets with no name start here, far from any class's own numbers. */
export const FIRST_BLANK = 10_000;
const BLANKS = 3;

/** Neighbors get different versions, in the class's own order. */
export function dealSheets({
  enrollmentIds,
  fit,
  isForAll,
  versions,
}: {
  enrollmentIds: readonly string[];
  fit: TestRules["fit"];
  /** The whole class's has a few with no name, for whoever comes that day. */
  isForAll: boolean;
  versions: readonly string[];
}): TestSheet[] {
  const letters = versions.filter((letter) => letter !== SHORT_VERSION);

  const named = enrollmentIds.map((enrollmentId, index) => {
    const { isLarge = false, isShort = false } = fit[enrollmentId] ?? {};

    return {
      enrollmentId,
      isLarge,
      number: index + 1,
      variant: isShort ? SHORT_VERSION : (letters[index % letters.length] ?? "A"),
    };
  });

  const blank = Array.from({ length: isForAll ? BLANKS : 0 }, (_, index) => ({
    enrollmentId: null,
    isLarge: false,
    number: FIRST_BLANK + index,
    variant: letters[index % letters.length] ?? "A",
  }));

  return [...named, ...blank];
}

const ID_DIGITS = 12;
const HEX = 16;

/** What a test's printed code holds of its id: 48 random bits of it. */
export function getTestNumber(assignmentId: string): number {
  return Number.parseInt(assignmentId.replaceAll("-", "").slice(-ID_DIGITS), HEX);
}
