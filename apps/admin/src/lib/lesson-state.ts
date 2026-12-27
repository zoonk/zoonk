import { libraryLessonStatusLabels } from "@/lib/library-lesson-filters";
import { type Lesson } from "@zoonk/db";

type LessonState = Pick<Lesson, "contentStatus" | "setAsideAt">;

/** A lesson's `StateMark`. One set aside is out of use, however far its writing got. */
export function lessonStateMark({ contentStatus, setAsideAt }: LessonState) {
  return setAsideAt
    ? { children: libraryLessonStatusLabels.setAside, state: "quarantined" }
    : { children: libraryLessonStatusLabels[contentStatus], state: contentStatus };
}

export function isLessonInUse({ contentStatus, setAsideAt }: LessonState): boolean {
  return contentStatus === "completed" && !setAsideAt;
}
