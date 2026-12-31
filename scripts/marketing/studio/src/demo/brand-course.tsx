"use client";

import { type CompanyCourse, listCourseLessons } from "@zoonk/core/brands/lessons/company-course";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CourseScreen } from "@zoonk/learner-web/company/course-screen";
import { keepFinishedLesson } from "@zoonk/learner-web/company/finished-lessons";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useExtracted } from "next-intl";
import { SiteFrame } from "./brand-frame";

/** Far enough in for the button to say Continue. */
const DONE = 4;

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

/** A roastery's course, as someone finds it on the day they come back. */
export function CoursePage() {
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

  return (
    <SiteFrame company="roastery">
      <CourseScreen course={course} home="" />
    </SiteFrame>
  );
}
