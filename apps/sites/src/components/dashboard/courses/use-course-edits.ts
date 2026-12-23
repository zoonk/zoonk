"use client";

import { publishChangeAction, publishEditAction } from "@/lib/dashboard/change-actions";
import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { usePublish } from "../use-publish";

/** A course, or one of its chapters or lessons. */
export type CoursePart = { id: string; model: "Chapter" | "Course" | "Lesson"; title: string };

function withTitle(course: BrandCourseDetail, { id, title }: CoursePart): BrandCourseDetail {
  return {
    ...course,
    chapters: course.chapters.map((chapter) => ({
      ...chapter,
      lessons: chapter.lessons.map((lesson) => (lesson.id === id ? { ...lesson, title } : lesson)),
      title: chapter.id === id ? title : chapter.title,
    })),
    title: course.id === id ? title : course.title,
  };
}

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

  /** `was` is the title the person had in front of them. */
  function rename({ was, ...part }: CoursePart & { was: string }) {
    publish({
      message: t("Renamed"),
      onStart: () => show(withTitle(course, part)),
      save: () =>
        publishEditAction({
          id: part.id,
          model: part.model,
          set: { title: part.title },
          was: { title: was },
        }),
    });
  }

  function archive({ id, model }: Pick<CoursePart, "id" | "model">) {
    publish({
      message: t("Archived"),
      onPublished: () => {
        if (model === "Course") {
          router.push("/dashboard/courses");
        }
      },
      onStart: () => show(without(course, id)),
      save: () => publishChangeAction({ archive: true, id, model }),
    });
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
          was: {
            setLessons:
              course.chapters
                .find((chapter) => chapter.id === chapterId)
                ?.lessons.map((lesson) => lesson.id) ?? [],
          },
        }),
    });
  }

  return { archive, course, orderChapters, orderLessons, rename };
}
