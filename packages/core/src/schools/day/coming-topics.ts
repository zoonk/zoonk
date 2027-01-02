import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { findComing } from "../teaching/find-coming";
import { type ComingLesson, readComingLessons } from "../teaching/get-plan-list";
import { askTeachingAhead } from "../teaching/teaching-ahead";
import { type Today } from "./list-today";

/** What a class does next. It has a plan already, or it's what its curriculum has next. */
export const comingTopicSchema = z
  .object({
    classSubjectId: z.string(),
    /** Its plan is there already, so planning it is no wait. */
    isWritten: z.boolean(),
    picture: lessonIconSchema,
    planId: z.string().nullable(),
    title: z.string(),
  })
  .meta({ id: "ComingTopic" });

function toTopic(coming: ComingLesson | null | undefined) {
  return coming?.lesson
    ? {
        classSubjectId: coming.classSubjectId,
        isWritten: coming.lesson.isWritten,
        picture: coming.lesson.picture,
        planId: coming.lesson.planId,
        title: coming.lesson.title,
      }
    : null;
}

/** What each class of whoever asks does next. */
export async function askComing(): Promise<ComingLesson[]> {
  const ahead = await askTeachingAhead();
  return ahead.status === "ready" ? readComingLessons(ahead.data) : [];
}

/** The day with what each class does next, which the website's pages read beside it. */
export function addTopics(today: Today, coming: readonly ComingLesson[]): Today {
  const withTopic = <
    Meeting extends Parameters<typeof findComing>[1] & { plans: readonly unknown[] },
  >(
    meeting: Meeting,
  ): Meeting => ({
    ...meeting,
    topic: meeting.plans.length === 0 ? toTopic(findComing(coming, meeting)) : null,
  });

  return {
    ...today,
    classes: today.classes.map((one) => ({
      ...one,
      subjects: one.subjects.map((subject) => ({
        ...subject,
        topic: toTopic(
          coming.find((next) => next.classSubjectId === subject.classSubjectId && next.lesson),
        ),
      })),
    })),
    meetings: today.meetings.map((meeting) => withTopic(meeting)),
    next: today.next && withTopic(today.next),
  };
}
