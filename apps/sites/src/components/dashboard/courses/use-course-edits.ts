"use client";

import { publishChangeAction, publishEditAction } from "@/lib/dashboard/change-actions";
import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { usePublish } from "../use-publish";
import { type CoursePart } from "./edit-part";

function without(course: BrandCourseDetail, id: string): BrandCourseDetail {
  return {
    ...course,
    chapters: course.chapters
      .filter((chapter) => chapter.id !== id)
      .map((chapter) => ({
        ...chapter,
        lessons: chapter.lessons.filter((lesson) => lesson.id !== id),
      })),
  };
}

function inOrder<Row extends { id: string }>(rows: readonly Row[], ids: readonly string[]): Row[] {
  return ids.flatMap((id) => rows.find((row) => row.id === id) ?? []);
}

function toPlaces(chapters: BrandCourseDetail["chapters"]) {
  return chapters.map(({ area, id, level }) => ({ area, chapterId: id, level }));
}

/** What a course's team does to it: each edit is live at once, and can be undone. */
export function useCourseEdits(saved: BrandCourseDetail) {
  const t = useExtracted();
  const router = useRouter();
  const { publish } = usePublish();
  const [course, show] = useOptimistic(saved);

  const deleted = {
    Chapter: t("Chapter deleted"),
    Course: t("Course deleted"),
    Lesson: t("Lesson deleted"),
  };

  function listLessonIds(chapterId: string): string[] {
    const chapter = course.chapters.find(({ id }) => id === chapterId);
    return (chapter?.lessons ?? []).map(({ id }) => id);
  }

  function remove({ id, model }: Pick<CoursePart, "id" | "model">) {
    const change = { archive: true as const, id, model };

    publish({
      message: deleted[model],
      onPublished: () => {
        if (model === "Course") {
          router.push("/dashboard/lessons");
        }
      },
      onStart: () => show(without(course, id)),
      save: (keyOf) =>
        model === "Chapter"
          ? publishEditAction({ ...change, was: { lessonIds: listLessonIds(id) } })
          : publishChangeAction(change, keyOf(change)),
    });
  }

  /** A chapter goes with its last lesson, and a course keeps at least one. */
  function removeLesson({ chapterId, id }: { chapterId: string; id: string }) {
    const chapter = course.chapters.find((row) => row.id === chapterId);

    if (chapter && chapter.lessons.length > 1) {
      remove({ id, model: "Lesson" });
    } else {
      removeChapter(chapterId);
    }
  }

  function removeChapter(id: string) {
    if (course.chapters.length > 1) {
      remove({ id, model: "Chapter" });
    } else {
      showErrorToast(t("A course needs a lesson. Delete the course instead."));
    }
  }

  function orderChapters(ids: string[]) {
    const chapters = inOrder(course.chapters, ids);

    publish({
      message: t("New order saved"),
      onStart: () => show({ ...course, chapters }),
      save: () =>
        publishEditAction({
          id: course.id,
          model: "Course",
          setChapters: toPlaces(chapters),
          was: { setChapters: toPlaces(course.chapters) },
        }),
    });
  }

  function orderLessons(chapterId: string, ids: string[]) {
    publish({
      message: t("New order saved"),
      onStart: () =>
        show({
          ...course,
          chapters: course.chapters.map((chapter) =>
            chapter.id === chapterId
              ? { ...chapter, lessons: inOrder(chapter.lessons, ids) }
              : chapter,
          ),
        }),
      save: () =>
        publishEditAction({
          id: chapterId,
          model: "Chapter",
          setLessons: ids,
          was: { setLessons: listLessonIds(chapterId) },
        }),
    });
  }

  return { course, orderChapters, orderLessons, remove, removeChapter, removeLesson };
}
