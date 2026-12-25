import { type ContentStage } from "@zoonk/db/enums";
import { z } from "zod";
import { type PlanContent, type Swap } from "./plan-content";
import { type WritingTaskContent } from "./writing-task-content";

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

export type ListedItem = NamedItem & {
  /** Null when the title is ours, or its license asks for nothing. */
  credit: Credit | null;
  isWriting: boolean;
  /** Whether a class can be given from it now. */
  isWritten: boolean;
  skillIds: string[];
};

/** One version of a plan, as it was written. */
export type SharedPlan = {
  content: PlanContent;
  /** The words a mistake was put right with, when that's all this version changed. */
  corrects: Swap[];
  id: string;
  itemIds: string[];
  language: string;
  stage: ContentStage | null;
  version: number;
};

/** One version of something to give a class to write. */
export type SharedTask = {
  content: WritingTaskContent;
  id: string;
  itemId: string;
  language: string;
  stage: ContentStage | null;
};

export type WrittenLesson = {
  id: string;
  minutes: number;
  stage: ContentStage | null;
  title: string;
};

/** Why there's no class to give from an item yet. */
export type ItemWait =
  /** Nobody asked for it. `opensOn` is the day it could be written, when the money for this month is gone. */
  | { kind: "notWritten"; opensOn: string | null }
  /**
   * `noneLeft`: the school's plan has nothing left for new ones. `own`: from the school's own curriculum,
   * which nobody else reads. `stopped`: it didn't pass its readers, so our team looks at it.
   */
  | { kind: "noneLeft" | "own" | "stopped" | "tooYoung" | "writing" };
