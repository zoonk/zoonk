import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";

export type LawCourse = {
  /** `none`: nobody asked for it yet. It's given like any other, and written then. */
  course: "none" | "waiting" | "writing" | "written";
  lessons: readonly { isWritten: boolean; picture: LessonIcon | null; title: string }[];
};
