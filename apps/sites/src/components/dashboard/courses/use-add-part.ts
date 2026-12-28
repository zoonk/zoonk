"use client";

import { addPartAction } from "@/lib/dashboard/course-actions";
import { type PublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import { type NewCoursePart } from "@zoonk/core/brands/courses/add-course-part";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { usePublish } from "../use-publish";

/** Adds a lesson, a chapter or a course, and opens its lesson for someone writing it themselves. */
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
    message: string;
    onAdded: () => void;
    /** Whether to go on writing the lesson. */
    opens: boolean;
    part: NewCoursePart;
  }) {
    const added: { courseId?: string; lessonId?: string } = {};

    publish({
      message,
      onPublished: () => {
        onAdded();

        const joined = courseId ?? added.courseId;

        if (opens && joined && added.lessonId) {
          router.push(`/dashboard/courses/${joined}/${added.lessonId}`);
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
