import { type DraftAskProblem } from "@zoonk/db/enums";
import { type DraftProblem } from "../lesson-drafts/draft-problems";

/** `screenId` is null for what the lesson itself lacks, and for why our AI couldn't write it. */
export type LessonProblem = {
  code: DraftAskProblem | DraftProblem["code"];
  /** Why our AI couldn't write it, in its material's own words. */
  said?: string;
  screenId: string | null;
};

/** Where a lesson of a course is, for its team. */
export type LessonState = {
  /** What a live one still shows that the company's own page no longer says, such as a command. */
  gone: readonly string[];
  /** What our AI left out of it without saying why, until someone changes it: a command or a file. */
  missing: readonly string[];
  /** A live one has changes nobody published yet. */
  isEdited: boolean;
  /** The first thing it lacks to go live. Null for one that's ready, and for one nobody wrote. */
  problem: LessonProblem | null;
  /** When its draft was last saved, so a press publishes the one its person saw. */
  savedAt: string | null;
  /** `draft` says something only the team reads, and `live` is what people open. */
  status: "draft" | "live" | "unwritten" | "writing";
  /** What its draft calls it, which isn't its name until it's published. Null without a draft. */
  title: string | null;
};

/** Whether its course can go live with it. */
export const isReadyLesson = ({ problem, status }: LessonState): boolean =>
  status === "live" || (status === "draft" && !problem);
