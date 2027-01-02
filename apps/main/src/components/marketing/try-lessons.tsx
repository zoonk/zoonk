import { type ReadyLesson } from "@zoonk/core/catalog/ready-lesson-contract";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { type EntryOrigin, getReadyLessonHref } from "@zoonk/learner-web/lib/lessons/lesson-origin";
import { readReadyLessonsPage } from "@zoonk/learner-web/lib/ready-lessons/read-ready-lessons";
import { BookOpenIcon, GraduationCapIcon, LanguagesIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import "@/components/public/public-try.css";

const TITLE_ID = "try-a-lesson";

/** A page shows a short list; the app's sheet has search and every page. */
const SHOWN = 3;

const KIND_ICON = {
  exam: GraduationCapIcon,
  language: LanguagesIcon,
  learn: BookOpenIcon,
} as const;

function LessonLink({
  origin,
  ready: { course, kind, lesson },
}: {
  origin: EntryOrigin;
  ready: ReadyLesson;
}) {
  const Icon = KIND_ICON[kind];

  return (
    <li>
      <Link
        className="st-try-row st-card"
        href={getReadyLessonHref({ lessonId: lesson.id, origin })}
        rel="nofollow"
      >
        <Icon aria-hidden="true" className="st-try-kind" />
        <span className="st-try-words">
          <b>{course.title}</b>
          <span>{lesson.title}</span>
        </span>
      </Link>
    </li>
  );
}

/** A few lessons anyone can play at once, each from a course of its own. */
export async function TryLessons({
  languagesOnly = false,
  origin,
}: {
  /** Only lessons that teach a language. */
  languagesOnly?: boolean;
  /** The page it's on, which a tried lesson leads back to. */
  origin: EntryOrigin;
}) {
  const [t, { lessons: ready }] = await Promise.all([
    getExtracted(),
    readReadyLessonsPage({ languagesOnly }),
  ]);

  const lessons = ready.slice(0, SHOWN);

  if (lessons.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby={TITLE_ID} className="st-try st-wrap">
      <h2 className="st-try-title" id={TITLE_ID}>
        {t({
          description:
            "Over a short list of real lessons anyone can play now, to see how Zoonk works. One lesson each, never a whole course.",
          message: "Try a lesson",
        })}
      </h2>
      <ul className="st-try-list">
        {lessons.map((item) => (
          <LessonLink key={item.lesson.id} origin={origin} ready={item} />
        ))}
      </ul>
    </section>
  );
}
