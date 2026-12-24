import { ContentStage } from "@zoonk/db/enums";
import { z } from "zod";
import { planContentSchema, swapSchema } from "./plan-content";
import { writingTaskContentSchema } from "./writing-task-content";

export const contentStageSchema = z.enum(ContentStage).meta({ id: "ContentStage" });

/** The line a license asks for wherever the text is shown, and where that license is. */
export const creditSchema = z.object({ license: z.string().nullable(), words: z.string() });
export type Credit = z.output<typeof creditSchema>;

/** An item as a list names it. */
const namedItemSchema = z.object({
  code: z.string().nullable(),
  id: z.string(),
  title: z.string(),
});
export type NamedItem = z.output<typeof namedItemSchema>;

export const libraryItemSchema = namedItemSchema
  .extend({
    credit: creditSchema.nullable(),
    curriculum: z.string(),
    framework: z.string(),
    gradeKeys: z.array(z.string()),
    /** What it sits under, for a curriculum with no codes. Null when we may not show it. */
    heading: z.string().nullable(),
    /** A code of an official exam's own list. It opens the topics it asks about, and nobody plans from it. */
    isExam: z.boolean(),
    /** False for what the curriculum doesn't ask anymore: whoever has it still reads it, and nobody plans it again. */
    isOffered: z.boolean(),
    /** False for a curriculum the school brought itself. */
    isShared: z.boolean(),
    /** Whether it's about writing, so it comes with something to write. */
    isWriting: z.boolean(),
    language: z.string(),
    link: z.string().nullable(),
    subjectKeys: z.array(z.string()),
    /** The publisher's own words, where their license lets us show them. */
    text: z.string().nullable(),
  })
  .meta({ id: "LibraryItem" });
export type LibraryItem = z.output<typeof libraryItemSchema>;

export const listedItemSchema = namedItemSchema
  .extend({
    /** Null when the title is ours, or its license asks for nothing. */
    credit: creditSchema.nullable(),
    isWriting: z.boolean(),
    /** Whether a class can be given from it now. */
    isWritten: z.boolean(),
    skillIds: z.array(z.string()),
  })
  .meta({ id: "ListedItem" });
export type ListedItem = z.output<typeof listedItemSchema>;

/** One version of a plan, as it was written. */
export const sharedPlanSchema = z
  .object({
    content: planContentSchema,
    /** The words a mistake was put right with, when that's all this version changed. */
    corrects: z.array(swapSchema),
    id: z.string(),
    itemIds: z.array(z.string()),
    language: z.string(),
    stage: contentStageSchema.nullable(),
    version: z.number(),
  })
  .meta({ id: "SharedPlan" });
export type SharedPlan = z.output<typeof sharedPlanSchema>;

/** One version of something to give a class to write. */
export const sharedTaskSchema = z
  .object({
    content: writingTaskContentSchema,
    id: z.string(),
    itemId: z.string(),
    language: z.string(),
    stage: contentStageSchema.nullable(),
  })
  .meta({ id: "SharedWritingTask" });
export type SharedTask = z.output<typeof sharedTaskSchema>;

export const writtenLessonSchema = z
  .object({
    id: z.string(),
    minutes: z.number(),
    stage: contentStageSchema.nullable(),
    title: z.string(),
  })
  .meta({ id: "WrittenLesson" });

/** Why there's no class to give from an item yet. */
export const itemWaitSchema = z
  .discriminatedUnion("kind", [
    /** Nobody asked for it. `opensOn` is the day it could be written, when the money for this month is gone. */
    z.object({ kind: z.literal("notWritten"), opensOn: z.string().nullable() }),
    z.object({
      /**
       * `noneLeft`: the school's plan has nothing left for new ones. `own`: from the school's own curriculum,
       * which nobody else reads. `stopped`: it didn't pass its readers, so our team looks at it.
       */
      kind: z.enum(["noneLeft", "own", "stopped", "tooYoung", "writing"]),
    }),
  ])
  .meta({ id: "ItemWait" });
export type ItemWait = z.output<typeof itemWaitSchema>;
