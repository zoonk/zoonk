import { type Placed, placeStyle } from "@/components/marketing/poster";
import { LessonRichLine } from "@zoonk/learn/rich-text/lesson-rich-text";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { type LessonPicture, type ShownLesson } from "./library-lessons";

function LessonFace({ picture: { description, screen } }: { picture: LessonPicture }) {
  if (screen?.kind === "choice") {
    return (
      <>
        <p className="st-lesson-ask">
          <LessonRichLine text={screen.question} />
        </p>
        <ul className="st-lesson-options">
          {screen.options.map((option) => (
            <li key={option.id}>
              <span>
                <LessonRichLine text={option.text} />
              </span>
            </li>
          ))}
        </ul>
      </>
    );
  }

  if (screen) {
    return <RichTextBlocks className="st-lesson-words" text={screen.text} />;
  }

  return <p className="st-lesson-words">{description}</p>;
}

/** A lesson as it opens, drawn as a card on its poster, whose own words name the lesson. */
export function LessonCard({ picture, ...placed }: Placed & { picture: LessonPicture }) {
  return (
    <div aria-hidden="true" className="st-piece st-lesson" style={placeStyle(placed)}>
      <LessonFace picture={picture} />
    </div>
  );
}

/**
 * The same card on a first screen, where it opens the lesson. Its height is the lesson's words', so
 * its place counts up from the scene's foot and a short one still stands beside the character there.
 */
export function LessonCardLink({ lesson, ...placed }: Placed & { lesson: ShownLesson }) {
  return (
    <Link
      aria-label={lesson.title}
      className="st-piece st-lesson st-lesson-standing"
      href={lesson.href}
      style={placeStyle(placed)}
    >
      <span className="st-lesson-name">{lesson.title}</span>
      <LessonFace picture={lesson.picture} />
    </Link>
  );
}
