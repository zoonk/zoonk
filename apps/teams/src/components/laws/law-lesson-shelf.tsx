import { type PublicLesson } from "@/lib/public-lessons";
import { getTryLessonPath } from "@/lib/try-paths";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { CourseArt } from "@zoonk/learn/_components/course-cover";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";

function LessonCover({
  lawPicture,
  lesson: { id, picture, title },
  need,
}: {
  lawPicture: LessonIcon;
  lesson: PublicLesson;
  need: string;
}) {
  const inside = (
    <>
      <CourseArt
        isDraft={picture === null}
        loading="lazy"
        picture={picture ?? lawPicture}
        style={{ background: "var(--st-surface)" }}
      />
      <b>{title}</b>
    </>
  );

  return (
    <li>
      {id ? (
        <a href={getTryLessonPath(id, need)} rel="nofollow">
          {inside}
        </a>
      ) : (
        inside
      )}
    </li>
  );
}

/** The course by its lessons. One that's written opens as people get it, with no account. */
export function LawLessonShelf({
  lessons,
  need,
  picture: lawPicture,
}: {
  lessons: readonly PublicLesson[];
  /** What the visitor looks for, which goes along to the lesson and back. */
  need: string;
  /** The law's own, for a lesson that has none yet. */
  picture: LessonIcon;
}) {
  const t = useExtracted();
  const values = { count: lessons.length, em };

  const isOpen = lessons.some(({ id }) => id !== null);

  const title = isOpen
    ? t.rich({
        description:
          "Over the lessons of a course on a law, on its public page, each a picture that opens the lesson. <em> marks the part on its own line.",
        message: "{count, plural, one {# lesson.} other {# lessons.}} <em>Try the first one.</em>",
        values,
      })
    : t.rich({
        description:
          "Over the names of a law's lessons, on its public page, before they open there. <em> marks the part on its own line.",
        message: "{count, plural, one {# lesson,} other {# lessons,}} <em>a few minutes each.</em>",
        values,
      });

  return (
    <Field tone="sky">
      <div className="st-wrap st-room teams-shelves teams-law-lessons">
        <section>
          <Headline size="small">{title}</Headline>
          {/* Scrolled sideways on a phone, also by keyboard while none of them opens. */}
          <ul tabIndex={isOpen ? undefined : 0}>
            {lessons.map((lesson) => (
              <LessonCover key={lesson.title} lawPicture={lawPicture} lesson={lesson} need={need} />
            ))}
          </ul>
        </section>
      </div>
    </Field>
  );
}
