import { type LibraryLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { toWords } from "@/lib/public/plain-words";
import { type getLessonUrls } from "@/lib/public/public-canonical";
import { breadcrumbJsonLd, lessonJsonLd } from "@/lib/public/structured-data";
import { type CourseLevel } from "@zoonk/db/enums";
import { JsonLd } from "@zoonk/ui/components/json-ld";

type Facts = {
  /** What the lesson teaches, in its own sentences. */
  ideas: readonly string[];
  lesson: { description: string; title: string };
  levelLabels: Record<CourseLevel, string>;
  route: LibraryLessonRoute;
  urls: Awaited<ReturnType<typeof getLessonUrls>>;
};

export function toLessonJsonLd({
  ideas,
  lesson,
  levelLabels,
  route: { chapter, course },
  urls,
}: Facts) {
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
  return <JsonLd items={toLessonJsonLd(facts)} />;
}
