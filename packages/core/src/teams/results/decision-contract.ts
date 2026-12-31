import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { wordsGapSchema } from "../languages/words-gap";
import { shownPersonSchema } from "../people/person-look-contract";
import { practicePersonSchema } from "../pictures/read-practice-person";

/** A decision about one course, which its picture says first. */
const aboutSchema = z.object({
  id: uuidSchema(),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
});

export const decisionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("join"),
    people: z.array(
      z.object({
        /** The one they logged in with. They typed the name. */
        email: z.string(),
        group: z.string().nullable(),
        id: uuidSchema(),
        name: z.string(),
      }),
    ),
  }),
  /** Whoever takes a course and reads a language that what the company wrote about it isn't in. */
  aboutSchema.extend({
    gap: wordsGapSchema,
    kind: z.literal("otherLanguage"),
    /** The first of its readers. */
    people: z.array(shownPersonSchema),
  }),
  /** People somebody said yes to, who get in once the company has a plan. */
  z.object({ count: z.int(), kind: z.literal("plan") }),
  z.object({
    /** Null: whoever wrote it left their name off. */
    from: shownPersonSchema.nullable(),
    id: uuidSchema(),
    /** They say something in it is wrong. Otherwise they ask. */
    isWrong: z.boolean(),
    kind: z.literal("note"),
    title: z.string().nullable(),
    words: z.string(),
  }),
  z.object({
    from: shownPersonSchema,
    id: uuidSchema(),
    kind: z.literal("shown"),
    title: z.string().nullable(),
    who: practicePersonSchema.nullable(),
  }),
  /** Somebody at the company has to teach it. */
  aboutSchema.extend({ dueOn: z.date(), kind: z.literal("class"), toGo: z.int() }),
  /** Whoever took it and has only a name to sign, on a screen or on the sheet somebody prints. */
  z.object({
    count: z.int(),
    kind: z.literal("signatures"),
    trainings: z.array(z.object({ id: uuidSchema(), title: z.string() })),
  }),
  aboutSchema.extend({ kind: z.literal("yourPart"), left: z.int() }),
  aboutSchema.extend({ keeper: z.string().nullable(), kind: z.literal("stillRight") }),
  aboutSchema.extend({ kind: z.literal("draft"), since: z.date() }),
  z.object({
    id: uuidSchema(),
    kind: z.literal("proposal"),
    since: z.date(),
    title: z.string().nullable(),
    via: z.string().nullable(),
    what: z.enum(["course", "give", "lessons", "path", "reminder", "situation"]),
  }),
]);

export type Decision = z.output<typeof decisionSchema>;

export type DecisionOf<Kind extends Decision["kind"]> = Extract<Decision, { kind: Kind }>;
