import { Link } from "@/i18n/navigation";
import { listPageSampleLessons } from "@/lib/goals/sample-lessons";
import { getSampleLessonHref } from "@/lib/public/public-hrefs";
import { getTotalDurationLabel } from "@/lib/public/public-labels";
import { type SampleLesson } from "@zoonk/core/catalog/sample-lesson-contract";
import { BookOpenIcon, GraduationCapIcon, LanguagesIcon, PlayIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

const TITLE_ID = "try-a-lesson";

const KIND_ICON = {
  exam: GraduationCapIcon,
  language: LanguagesIcon,
  learn: BookOpenIcon,
} as const;

async function LessonLink({ course, kind, lesson }: SampleLesson) {
  const duration = await getTotalDurationLabel(lesson.minutes);
  const Icon = KIND_ICON[kind];

  return (
    <li>
      <Link
        className="st-try-row"
        href={getSampleLessonHref({ lessonId: lesson.id, origin: "/" })}
        prefetch="auto"
        rel="nofollow"
      >
        <Icon aria-hidden="true" className="st-try-kind" />
        <span className="st-try-words">
          <b>{course.title}</b>
          <span>{lesson.title}</span>
        </span>
        <span className="st-try-time">{duration}</span>
        <PlayIcon aria-hidden="true" className="st-try-play" />
      </Link>
    </li>
  );
}

/** Real lessons to play at once, under the box; nothing where no course has its first one written. */
export async function HomeLessons() {
  const [t, lessons] = await Promise.all([getExtracted(), listPageSampleLessons()]);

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
