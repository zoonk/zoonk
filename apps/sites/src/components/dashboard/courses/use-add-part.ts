"use client";

import { addPartAction } from "@/lib/dashboard/course-actions";
import { type PublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import { type NewCoursePart } from "@zoonk/core/brands/courses/add-course-part";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { usePublish } from "../use-publish";
import { toLessonHref } from "./lesson-href";

const isTeams = ({ kind }: NewCoursePart) =>
  kind === "teamChapter" || kind === "teamCourse" || kind === "teamLesson";

/** Adds a lesson, a chapter or a course, and opens what someone goes on with: its lesson, or an empty course. */
export function useAddPart() {
  const router = useRouter();
  const { publish, publishing } = usePublish();

  function add({
    courseId,
    message,
    onAdded,
    opens,
    part,
  }: {
    /** The course it joins; none for a new one, which says its own. */
    courseId?: string;
    /** What the person hears. Left out when what opens says it. */
    message?: string;
    onAdded?: () => void;
    /** Whether to go on with what's added. */
    opens: boolean;
    part: NewCoursePart;
  }) {
    const added: { courseId?: string; lessonId?: string } = {};

    publish({
      message,
      onPublished: () => {
        onAdded?.();

        const joined = courseId ?? added.courseId;

        if (opens && joined) {
          router.push(
            added.lessonId
              ? toLessonHref({ courseId: joined, id: added.lessonId, teamOnly: isTeams(part) })
              : `/dashboard/courses/${joined}`,
          );
        }
      },
      save: async (keyOf): Promise<PublishAnswer> => {
        const answer = await addPartAction({ part, requestKey: keyOf(part) });
        added.courseId = answer.courseId;
        added.lessonId = answer.lessonId;
        return answer;
      },
    });
  }

  return { add, adding: publishing };
}
