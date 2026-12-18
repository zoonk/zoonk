import { Link } from "@/i18n/navigation";
import { getReadyLessonHref } from "@/lib/public/public-hrefs";
import { readReadyLessons } from "@/lib/ready-lessons/read-ready-lessons";
import { type ReadyLesson } from "@zoonk/core/catalog/ready-lesson-contract";
import { BookOpenIcon, GraduationCapIcon, LanguagesIcon, PlayIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

const TITLE_ID = "try-a-lesson";

/** The home page shows a short list; the app's sheet has search and every page. */
const SHOWN = 3;

const KIND_ICON = {
  exam: GraduationCapIcon,
  language: LanguagesIcon,
  learn: BookOpenIcon,
} as const;

function LessonLink({ course, kind, lesson }: ReadyLesson) {
  const Icon = KIND_ICON[kind];

  return (
    <li>
      <Link
        className="st-try-row"
        href={getReadyLessonHref({ lessonId: lesson.id, origin: "/" })}
        prefetch="auto"
        rel="nofollow"
      >
        <Icon aria-hidden="true" className="st-try-kind" />
        <span className="st-try-words">
          <b>{course.title}</b>
          <span>{lesson.title}</span>
        </span>
        <PlayIcon aria-hidden="true" className="st-try-play" />
      </Link>
    </li>
  );
}

export async function HomeLessons() {
  const [t, { lessons: ready }] = await Promise.all([getExtracted(), readReadyLessons()]);
  const lessons = ready.slice(0, SHOWN);

  if (lessons.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby={TITLE_ID} className="st-try">
      <h2 className="st-try-title" id={TITLE_ID}>
        {t({
          description:
            "Over a short list of real lessons anyone can play now, to see how Zoonk works. One lesson each, never a whole course.",
          message: "Try a lesson",
        })}
      </h2>
      <ul className="st-try-list">
        {lessons.map((item) => (
          <LessonLink key={item.lesson.id} {...item} />
        ))}
      </ul>
    </section>
  );
}
