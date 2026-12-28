import { type CourseOutlineNeed } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type SkillOutlineAskRef } from "@zoonk/core/lookahead/skill-outline-ask";
import { type ContentAnalytics } from "../_shared/content-analytics";

export type CourseOutlineInput = CourseOutlineNeed & {
  /** A level no plan waits on, so nobody is told their lessons are being written. */
  ahead?: true;
  analytics?: ContentAnalytics;
  /** The learner's ask that started this run; the run that ends the chain, written or not, ends it. */
  ask?: SkillOutlineAskRef;
  waitedSkillId?: string;
  background?: boolean;
  attempt?: number;
  /** A guest's goal leaves the course's background work to a learner with an account, for the guests' daily budget. */
  forGuest?: boolean;
};

export type CourseOutlineResult =
  | { nextRunId?: string; status: "busy" | "joined" }
  | { bandsWritten: number; chapterIds: string[]; status: "written" };

export type CourseOutlineContext = Omit<CourseOutlineInput, "attempt" | "bands"> & {
  workflowRunId: string;
};
