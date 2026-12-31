import { type DraftAskProblem } from "@zoonk/db/enums";
import { type DraftProblem } from "../lesson-drafts/draft-problems";

/** `screenId` is null for what the lesson itself lacks, and for why our AI couldn't write it. */
export type LessonProblem = {
  code: DraftAskProblem | DraftProblem["code"];
  screenId: string | null;
};

/** Where a lesson of a course is, for its team. */
export type LessonState = {
  /** A live one has changes nobody published yet. */
  isEdited: boolean;
  /** The first thing it lacks to go live. Null for one that's ready, and for one nobody wrote. */
  problem: LessonProblem | null;
  /** How many pictures it still waits for, which only the team can take. */
  shots: number;
  /** `draft` says something only the team reads, and `live` is what people open. */
  status: "draft" | "live" | "unwritten" | "writing";
};

/** Whether its course can go live with it. */
export const isReadyLesson = ({ problem, status }: LessonState): boolean =>
  status === "live" || (status === "draft" && !problem);
