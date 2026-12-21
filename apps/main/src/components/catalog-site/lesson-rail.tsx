import { Poster } from "@/components/marketing/poster";
import { Field, Headline } from "@/components/marketing/poster-field";
import { getTotalDurationLabel } from "@/lib/public/public-labels";
import { type Subject } from "@zoonk/learn/_components/subject-label";
import { PosterRail } from "@zoonk/ui/components/poster-rail";
import { type ComponentProps, type ReactNode } from "react";
import { CourseArtPiece } from "./course-art-piece";
import { type CourseTone } from "./course-tone";
import { LessonCard } from "./lesson-card";
import { type ShownLesson } from "./library-lessons";
import { TwoToneName } from "./two-tone-name";

/** The posters' colors in turn, no two neighbors alike. */
const RAIL_TONES: readonly CourseTone[] = ["sky", "peach", "mint", "blue", "violet"];

/** A longer name is set a size smaller, so its card still shows under it. */
const LONG_NAME = 26;

type RailArt = { course: ComponentProps<typeof CourseArtPiece>["course"]; subject: Subject };

/** What lies on a lesson's poster: how it opens over its number, else the course's art or the number alone. */
function LessonScene({ art, lesson }: { art?: RailArt; lesson: ShownLesson }) {
  const tilt = lesson.number % 2 === 0 ? 3 : -2;
  const hasPicture = Boolean(lesson.picture.screen ?? lesson.picture.description);

  if (!hasPicture && art) {
    return <CourseArtPiece at={[45, 40, 260, 0]} phone={[45, 40, 220, 0]} {...art} />;
  }

  return (
    <>
      <span aria-hidden="true" className="st-lesson-number">
        {lesson.number}
      </span>
      {hasPicture && (
        <LessonCard at={[30, 30, 290, tilt]} phone={[16, 26, 278, tilt]} picture={lesson.picture} />
      )}
    </>
  );
}

async function LessonPoster({
  art,
  lesson,
  tone,
}: {
  art?: RailArt;
  lesson: ShownLesson;
  tone: CourseTone;
}) {
  return (
    <Poster
      height={500}
      href={lesson.href}
      note={await getTotalDurationLabel(lesson.minutes)}
      size={lesson.title.length > LONG_NAME ? "goal" : "poster"}
      title={<TwoToneName name={lesson.title} />}
      tone={tone}
    >
      <LessonScene art={art} lesson={lesson} />
    </Poster>
  );
}

/** Lessons as posters side by side, each with its number and how it opens. */
export function LessonRail({
  art,
  children,
  label,
  lessons,
  title,
}: {
  /** The course's own picture, on the first poster when the page's first screen drew that lesson. */
  art?: RailArt;
  /** Under the rail, such as the way to the whole course. */
  children?: ReactNode;
  label: string;
  lessons: readonly ShownLesson[];
  title: ReactNode;
}) {
  if (lessons.length === 0) {
    return null;
  }

  return (
    <Field aria-labelledby="lessons-title" tone="paper">
      <div className="st-wrap st-rail-head">
        <Headline id="lessons-title">{title}</Headline>
      </div>
      <div className="st-lessons">
        <PosterRail label={label}>
          {lessons.map((lesson, index) => (
            <LessonPoster
              art={index === 0 ? art : undefined}
              key={lesson.id}
              lesson={lesson}
              tone={RAIL_TONES[index % RAIL_TONES.length] ?? "sky"}
            />
          ))}
        </PosterRail>
      </div>
      {children && <div className="st-wrap st-lessons-more">{children}</div>}
      <div className="st-rail-foot" />
    </Field>
  );
}
