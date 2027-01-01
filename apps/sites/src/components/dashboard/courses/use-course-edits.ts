"use client";

import { publishChangeAction, publishEditAction } from "@/lib/dashboard/change-actions";
import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { usePublish } from "../use-publish";
import { inOrder, toOutline } from "./course-outline";
import { type CoursePart } from "./edit-part";

type Chapters = BrandCourseDetail["chapters"];

const MIN_LESSONS = 2;

const withoutLesson = (chapters: Chapters, id: string): Chapters =>
  chapters.map((chapter) => ({
    ...chapter,
    lessons: chapter.lessons.filter((lesson) => lesson.id !== id),
  }));

/** What a course's team does to it: each edit is live at once, and can be undone. */
export function useCourseEdits(saved: BrandCourseDetail) {
  const t = useExtracted();
  const router = useRouter();
  const { publish } = usePublish();
  const [course, show] = useOptimistic(saved);
  const { chapters, teamOnly } = course;

  const lessons = chapters.flatMap((chapter) => chapter.lessons);
  const showChapters = (next: Chapters) => show({ ...course, chapters: next });
  const staying = lessons.filter(({ stays }) => stays).length;

  /** What of a course that goes is on the page all the same. */
  const toStaying = (gone: string) =>
    staying > 0
      ? `${gone}. ${t({
          description:
            "After “Course deleted.” or “It’s off your page.”: lessons it had that people still find on the page by themselves.",
          message:
            "{count, plural, one {# of its lessons is still on your page.} other {# of its lessons are still on your page.}}",
          values: { count: staying },
        })}`
      : gone;

  const deleted = {
    Chapter: t("Chapter deleted"),
    Course: toStaying(t("Course deleted")),
    Lesson: t("Lesson deleted"),
  };

  function remove({ id, model }: Pick<CoursePart, "id" | "model">) {
    const change = { archive: true as const, id, model };
    const chapter = chapters.find((row) => row.id === id);

    publish({
      message: deleted[model],
      onPublished: () => {
        if (model === "Course") {
          router.push("/dashboard/courses");
        }
      },
      onStart: () =>
        showChapters(
          withoutLesson(chapters, id).filter((row) => model !== "Chapter" || row.id !== id),
        ),
      save: (keyOf) =>
        model === "Chapter"
          ? publishEditAction({
              ...change,
              was: { lessonIds: (chapter?.lessons ?? []).map((lesson) => lesson.id) },
            })
          : publishChangeAction(change, keyOf(change)),
    });
  }

  /** Whoever opens a published course by its address finds one there, not a lesson by itself. */
  function isTooFew(leaving: readonly string[]): boolean {
    const left = lessons.filter(
      ({ id, state }) => state.status === "live" && !leaving.includes(id),
    );

    const isThin = Boolean(course.onPage?.isLive) && left.length < MIN_LESSONS;

    if (isThin) {
      showErrorToast(t("A course on your page has two lessons or more. Hide it instead."));
    }

    return isThin;
  }

  function removeChapter(id: string) {
    const leaving = (chapters.find((row) => row.id === id)?.lessons ?? []).map((row) => row.id);

    if (isTooFew(leaving)) {
      return;
    }

    if (chapters.length > 1) {
      remove({ id, model: "Chapter" });
    } else {
      showErrorToast(t("A course needs a lesson. Delete the course instead."));
    }
  }

  /** One that's somewhere else too only leaves this course. */
  function takeOut({ chapterId, id }: { chapterId: string; id: string }) {
    const ids = (chapters.find((row) => row.id === chapterId)?.lessons ?? []).map((row) => row.id);

    publish({
      message: t({
        description: "Once a lesson left a course. It's still on the page or in another course.",
        message: "Taken out of this course",
      }),
      onStart: () => showChapters(withoutLesson(chapters, id)),
      save: () =>
        publishEditAction({
          id: chapterId,
          model: "Chapter",
          setLessons: ids.filter((row) => row !== id),
          was: { setLessons: ids },
        }),
    });
  }

  /** A team's chapter goes with its last lesson. A page's can wait empty for its next one. */
  function removeLesson({ chapterId, id }: { chapterId: string; id: string }) {
    const isLast = chapters.find((row) => row.id === chapterId)?.lessons.length === 1;

    if (isTooFew([id])) {
      return;
    }

    if (teamOnly && isLast) {
      removeChapter(chapterId);
    } else if (lessons.find((row) => row.id === id)?.isElsewhere) {
      takeOut({ chapterId, id });
    } else {
      remove({ id, model: "Lesson" });
    }
  }

  function arrange(next: Chapters) {
    publish({
      message: t("New order saved"),
      onStart: () => showChapters(next),
      save: () =>
        publishEditAction({
          id: course.id,
          model: "Course",
          setOutline: toOutline(next),
          was: { setOutline: toOutline(chapters) },
        }),
    });
  }

  return {
    arrange,
    course,
    orderChapters: (ids: string[]) => arrange(inOrder(chapters, ids)),
    orderLessons: (chapterId: string, ids: string[]) =>
      arrange(
        chapters.map((chapter) =>
          chapter.id === chapterId
            ? { ...chapter, lessons: inOrder(chapter.lessons, ids) }
            : chapter,
        ),
      ),
    remove,
    removeChapter,
    removeLesson,
    toStaying,
  };
}

export type CourseEdits = ReturnType<typeof useCourseEdits>;
