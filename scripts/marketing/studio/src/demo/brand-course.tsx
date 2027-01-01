"use client";

import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { listCourseLessons } from "@zoonk/core/brands/lessons/course-lessons";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CourseScreen } from "@zoonk/learner-web/company/course-screen";
import { keepFinishedLesson } from "@zoonk/learner-web/company/finished-lessons";
import { LessonEnd } from "@zoonk/learner-web/company/lesson-end";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { BrandScreen, SiteFrame } from "./brand-frame";

/** Far enough in for the button to say Continue. */
const DONE = 4;
const MINUTES = 15;

function toChapter(
  id: string,
  { lessons, title }: { lessons: readonly string[]; title: string },
): CompanyCourse["chapters"][number] {
  return {
    id,
    lessons: lessons.map((name, place) => {
      const lessonId = `${id}-${place}`;
      return { id: lessonId, slug: lessonId, title: name };
    }),
    title,
  };
}

/** A roastery's course, with the first lessons finished here. */
function useCoffeeCourse(): CompanyCourse {
  const t = useExtracted("brandDemo");
  const language = useAppLocale();
  const title = t("Café coffee at home");

  const course: CompanyCourse = {
    chapters: [
      toChapter("cup", {
        lessons: [
          t("Grind right before you brew"),
          t("Weigh it, don’t guess"),
          t("Fix a cup that tastes sour"),
        ],
        title: t("Get the cup right"),
      }),
      toChapter("milk", {
        lessons: [t("Steam it until it’s silky"), t("Pour your first heart")],
        title: t("Master the milk"),
      }),
      toChapter("care", {
        lessons: [t("Make a bag taste good to the end"), t("Clean the machine in a minute")],
        title: t("Keep it good"),
      }),
    ],
    cover: { icon: null, picture: null },
    id: title,
    kind: "howTo",
    language,
    line: t("From a fresh bag to a cup you’d pay for."),
    minutes: MINUTES,
    needs: null,
    opening: null,
    product: { id: "product", name: "", slug: "product" },
    slug: title,
    title,
    topicId: null,
  };

  useFirstValue(() => {
    listCourseLessons(course)
      .slice(0, DONE)
      .forEach(({ id }) => keepFinishedLesson(id));
  });

  return course;
}

/** The course on the day someone comes back to it. */
export function CoursePage() {
  return (
    <SiteFrame company="roastery">
      <CourseScreen course={useCoffeeCourse()} home="" />
    </SiteFrame>
  );
}

/** Where a lesson of it ends: at the next one. */
export function CourseNext() {
  const course = useCoffeeCourse();
  const lessons = listCourseLessons(course);
  const next = lessons[DONE];

  return (
    <BrandScreen company="roastery">
      <div className="flex h-110 flex-col">
        <header className="flex h-14 shrink-0 items-center px-4">
          <XIcon aria-hidden="true" className="size-5" />
        </header>
        <LessonEnd
          action={null}
          company={{ name: "" }}
          course={course}
          home=""
          lessonId={lessons[DONE - 1]?.id ?? ""}
          next={next ? { courseSlug: course.slug, lessonSlug: next.slug, title: next.title } : null}
          title={lessons[DONE - 1]?.title ?? ""}
          visit={null}
        />
      </div>
    </BrandScreen>
  );
}
