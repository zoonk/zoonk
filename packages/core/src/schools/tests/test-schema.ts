import { z } from "zod";
import { itemImageSchema } from "../../library/items/item-image";
import { shaped } from "../access/shaped";
import { shownNameSchema } from "../day/see-class";
import { skillCodeSchema } from "../library/skill-codes";
import { shownSchema } from "../marks/plan-sharing";
import { WORK_STATES } from "../work/given-rows";
import { roundDaysSchema } from "./show-days";
import { skillListSchema } from "./skill-lists";
import { codesFromSchema } from "./test-codes";
import { TEST_WAYS, madeFromExamSchema } from "./test-rules";
import { takersSchema } from "./who-takes";

const choiceTallySchema = z.object({
  count: z.int(),
  isRight: z.boolean(),
  /** What a child who doesn't read yet touches. Null for an answer somebody reads. */
  picture: itemImageSchema.nullable(),
  /** Null for true and false, whose words are the app's. */
  text: z.string().nullable(),
});

const questionSchema = z.object({
  /** Who left it with no answer. */
  blanks: z.int(),
  /** Empty for one answered in writing. */
  choices: z.array(choiceTallySchema),
  /** A card can answer it. */
  fitsCard: z.boolean(),
  /** When its key was found wrong and everyone got its points. */
  fixedAt: z.iso.datetime().nullable(),
  /** We found its key wrong once the term was closed: the right one, and whose score would move. */
  found: z.object({ moves: z.array(z.string()), right: z.int().nullable() }).nullable(),
  id: z.string(),
  /** A voice asks it, and its answers are pictures. */
  isHeard: z.boolean(),
  itemId: z.string().nullable(),
  language: z.string(),
  /** How many answered. */
  of: z.int(),
  right: z.int(),
  skillId: z.string().nullable(),
  /** What it's asked with, such as the text above it. */
  support: shaped("QuestionSupport"),
  text: z.string(),
});

const levelSchema = z.object({ level: z.enum(["empty", "full", "half"]), personId: z.string() });

const skillSchema = z.object({
  /** Only for a class's first test: any other is read by its official lists too. */
  codes: z.array(skillCodeSchema),
  name: z.string(),
  of: z.int(),
  right: z.int(),
  skillId: z.string(),
  /** What each student who answered brings of it. */
  students: z.array(levelSchema),
});

/** A test, from its first draft to what its class answered. */
export const testSchema = z.object({
  askedItemIds: z.array(z.string()),
  /** Everybody it could be for, while its teacher can still say. Null once it's given, and for one that isn't theirs to say. */
  canBeFor: takersSchema.nullable(),
  classId: z.string(),
  className: z.string(),
  classSubjectId: z.string(),
  codesFrom: codesFromSchema,
  /** Null for any day. */
  day: z.iso.date().nullable(),
  /** The official exam it was drafted from. */
  exam: madeFromExamSchema.nullable(),
  /** The first day it could be: today, or when whoever takes it alone comes. */
  firstDay: z.iso.date(),
  /** The school has our lessons, and all that comes with them. */
  hasLessons: z.boolean(),
  isFirst: z.boolean(),
  /** False for one that a few students take alone, such as somebody new. */
  isForAll: z.boolean(),
  isGiven: z.boolean(),
  /** Whoever is asking gave it, so it's theirs to give another class. */
  /** Whoever takes it doesn't read yet, so it's asked by a voice on a screen, and in no other way. */
  isHeard: z.boolean(),
  isMine: z.boolean(),
  /** On screens, given and not closed yet, so somebody could still take it. */
  isOpen: z.boolean(),
  /** Whoever is asking reads no answer or score of it yet: it's still open, or other classes still have to sit it. */
  keepsResults: z.boolean(),
  languages: z.array(z.string()),
  /** The last day of one that stays open after its first. Null for any other. */
  lastDay: z.iso.date().nullable(),
  /** The same results by official lists. When it was made from an exam, that exam's goes first. */
  lists: z.array(skillListSchema),
  mayChange: z.boolean(),
  /** Whether this person may count what came in after a term closed. */
  mayCountLate: z.boolean(),
  /** On screens, with time left before its answers are out: a student may go on for longer. */
  mayGiveTime: z.boolean(),
  /** The same, for a later last day. */
  mayKeepOpen: z.boolean(),
  mayShare: z.boolean(),
  minutes: z.int().nullable(),
  missedId: z.string().nullable(),
  /** The next day this subject has class for them. Today isn't: paper is printed ahead. */
  nextDay: z.iso.date().nullable(),
  offersCards: z.boolean(),
  questions: z.array(questionSchema),
  /**
   * Set for a class's copy of a test many classes take: what it asks is its office's, and its teacher picks how and
   * on which of these days.
   */
  round: roundDaysSchema.nullable(),
  schoolId: z.string(),
  /** When students and then families see what they got. Null until its teacher shares it. */
  shown: shownSchema.nullable(),
  /** By skill, for its questions. */
  skillNames: z.record(z.string(), z.string()),
  skills: z.array(skillSchema),
  students: z.array(
    z.object({
      /** Their score came in after their term closed, so it isn't in it until somebody counts it. */
      cameAfter: z.boolean(),
      enrollmentId: z.string(),
      fit: z.object({ isLarge: z.boolean(), isShort: z.boolean() }).nullable(),
      name: shownNameSchema,
      personId: z.string(),
      /** Null before anything of theirs is here. */
      score: z.object({ got: z.number(), of: z.number(), waiting: z.int() }).nullable(),
      state: z.enum(WORK_STATES),
      variant: z.string().nullable(),
      wasAway: z.boolean(),
      workId: z.string().nullable(),
    }),
  ),
  timeZone: z.string(),
  title: z.string(),
  today: z.iso.date(),
  tries: z.int(),
  versions: z.int(),
  way: z.enum(TEST_WAYS),
  /** The youngest of the class, whom each question must suit. */
  youngest: z.int().nullable(),
});

export type SeenTest = z.output<typeof testSchema>;
