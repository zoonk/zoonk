import { Poster } from "@/components/marketing/poster-art";
import { Field, Headline } from "@/components/marketing/poster-field";
import { getTotalDurationLabel } from "@/lib/public/public-labels";
import { PosterRail } from "@zoonk/ui/components/poster-rail";
import { type ReactNode } from "react";
import { type CourseTone } from "./course-tone";
import { LessonCard } from "./lesson-card";
import { type ShownLesson } from "./library-lessons";
import { TwoToneName } from "./two-tone-name";

/** The posters' colors in turn, no two neighbors alike. */
const RAIL_TONES: readonly CourseTone[] = ["sky", "peach", "mint", "blue", "violet"];

/** A longer name is set a size smaller, so its card still shows under it. */
const LONG_NAME = 26;

/** What lies on a lesson's poster: how it opens over its number, or the number alone. */
function LessonScene({ lesson }: { lesson: ShownLesson }) {
  const tilt = lesson.number % 2 === 0 ? 3 : -2;
  const hasPicture = Boolean(lesson.picture.screen ?? lesson.picture.description);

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

/** A lesson's name runs to any length, so its card follows the words. */
const AFTER_WORDS = [0, 0] as const;

async function LessonPoster({ lesson, tone }: { lesson: ShownLesson; tone: CourseTone }) {
  return (
    <Poster
      height={500}
      href={lesson.href}
      note={await getTotalDurationLabel(lesson.minutes)}
      room={AFTER_WORDS}
      size={lesson.title.length > LONG_NAME ? "goal" : "poster"}
      title={<TwoToneName name={lesson.title} />}
      tone={tone}
    >
      <LessonScene lesson={lesson} />
    </Poster>
  );
}

/**
 * Lessons as posters side by side, each with its number and how it opens. One alone stands beside
 * the heading, so a laptop's row isn't left empty.
 */
export function LessonRail({
  children,
  label,
  lessons,
  title,
}: {
  /** Under the rail, such as the way to the whole course. */
  children?: ReactNode;
  label: string;
  lessons: readonly ShownLesson[];
  title: ReactNode;
}) {
  if (lessons.length === 0) {
    return null;
  }

  const [only] = lessons;

  if (lessons.length === 1 && only) {
    return (
      <Field aria-labelledby="lessons-title" tone="paper">
        <div className="st-wrap st-beside st-lessons-one">
          <div className="st-words">
            <Headline id="lessons-title">{title}</Headline>
            {children && <div className="st-lessons-more">{children}</div>}
          </div>
          <div className="st-lessons">
            <LessonPoster lesson={only} tone="sky" />
          </div>
        </div>
      </Field>
    );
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
