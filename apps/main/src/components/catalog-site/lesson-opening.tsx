import { CourseProgressScope } from "@/components/catalog/course-progress";
import { FirstQuestion } from "@/components/catalog/first-question";
import { StartLessonButton } from "@/components/public/start-lesson-button";
import { withOrigin } from "@/lib/public/public-hrefs";
import { getTotalDurationLabel } from "@/lib/public/public-labels";
import { type PublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/**
 * A lesson's first screen, as the lesson opens: its text and "Start the lesson", or its question,
 * where an answer starts the lesson. A lesson not written yet is written only on the press, so a
 * crawler following the page writes nothing.
 */
export async function LessonOpening({
  description,
  lessonId,
  origin,
  playerPath,
  screen,
}: {
  /** Shown when the lesson opens with neither words nor a question. */
  description: string | null;
  lessonId: string;
  origin: string;
  playerPath: string;
  screen: PublicLibraryLesson["firstScreen"];
}) {
  const t = await getExtracted();

  if (screen?.kind === "choice") {
    return (
      <div className="st-opening-question">
        <FirstQuestion
          lessonId={lessonId}
          origin={origin}
          playerPath={playerPath}
          screen={screen}
        />
      </div>
    );
  }

  const start = screen ? (
    <a className="st-bar-go st-cbar-go" href={withOrigin(playerPath, origin)}>
      {t("Start the lesson")}
      <ChevronRightIcon aria-hidden="true" className="st-cbar-chevron" />
    </a>
  ) : (
    <StartLessonButton className="st-bar-go st-cbar-go" lessonId={lessonId} origin={origin}>
      {t("Start the lesson")}
    </StartLessonButton>
  );

  return (
    <div className="st-opening-text">
      {screen?.kind === "text" ? (
        <RichTextBlocks className="st-opening-words" text={screen.text} />
      ) : (
        description && <p className="st-opening-words">{description}</p>
      )}
      <div className="st-opening-go">{start}</div>
    </div>
  );
}

/**
 * A lesson as it opens, framed as a plate: its title and minutes over its first screen, which works
 * as on the lesson's own page.
 */
export async function LessonOpeningPlate({
  courseId,
  headingId,
  lesson,
  minutes,
  origin,
  playerPath,
}: {
  courseId: string;
  headingId: string;
  lesson: PublicLibraryLesson;
  minutes: number;
  origin: string;
  playerPath: string;
}) {
  const duration = await getTotalDurationLabel(minutes);

  return (
    <CourseProgressScope courseId={courseId} lessonId={lesson.id}>
      <article aria-labelledby={headingId} className="st-plate st-opening">
        <header className="st-opening-head">
          <h3 id={headingId}>{lesson.title}</h3>
          <span className="st-opening-time">{duration}</span>
        </header>

        <LessonOpening
          description={lesson.description}
          lessonId={lesson.id}
          origin={origin}
          playerPath={playerPath}
          screen={lesson.firstScreen}
        />
      </article>
    </CourseProgressScope>
  );
}
