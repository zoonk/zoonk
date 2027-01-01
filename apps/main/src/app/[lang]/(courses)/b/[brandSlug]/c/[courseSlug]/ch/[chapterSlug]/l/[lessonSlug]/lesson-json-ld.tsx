import { type LibraryLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { type getLessonUrls } from "@/lib/public/public-canonical";
import { breadcrumbJsonLd, lessonJsonLd } from "@/lib/public/structured-data";
import { type CourseLevel } from "@zoonk/db/enums";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { JsonLd } from "@zoonk/ui/components/json-ld";

type Facts = {
  /** What the lesson teaches, in its own sentences. */
  ideas: readonly string[];
  lesson: { description: string; title: string };
  levelLabels: Record<CourseLevel, string>;
  route: LibraryLessonRoute;
  urls: Awaited<ReturnType<typeof getLessonUrls>>;
};

/** `toWords` turns an idea's formulas and marks into words its reader gets. */
export function toLessonJsonLd({
  ideas,
  lesson,
  levelLabels,
  route: { chapter, course },
  toWords,
  urls,
}: Facts & { toWords: (idea: string) => string }) {
  return [
    lessonJsonLd({
      course: { name: course.title, url: urls.course },
      description: lesson.description,
      language: course.language,
      level: levelLabels[chapter.level],
      name: lesson.title,
      teaches: ideas.map((idea) => toWords(idea)),
      url: urls.canonical,
    }),
    breadcrumbJsonLd([
      { name: course.title, url: urls.course },
      { name: chapter.title, url: urls.chapter },
      { name: lesson.title, url: urls.current },
    ]),
  ];
}

export function LessonJsonLd(facts: Facts) {
  const spoken = useSpokenText();

  return <JsonLd items={toLessonJsonLd({ ...facts, toWords: (idea) => spoken.inline(idea) })} />;
}
