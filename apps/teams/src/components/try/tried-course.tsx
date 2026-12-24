import { getTryLessonPath } from "@/lib/try-paths";
import { type SeenTry, type TriedLesson } from "@zoonk/core/teams/try/see-tried";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { BookOpenIcon, PenLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type Course = Extract<SeenTry, { kind: "course" }>;

function LessonRow({ id, minutes, title }: TriedLesson) {
  const t = useExtracted();

  const inside = (
    <>
      <ListRowIcon>{id ? <BookOpenIcon /> : <PenLineIcon />}</ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      {minutes !== null && (
        <ListRowTrailing>
          {t({
            description: "At the end of a lesson's row: about how long it takes.",
            message: "{minutes, number} min",
            values: { minutes },
          })}
        </ListRowTrailing>
      )}
    </>
  );

  return id ? (
    <ListRowLink href={getTryLessonPath(id)}>{inside}</ListRowLink>
  ) : (
    <ListRow>{inside}</ListRow>
  );
}

/** What stands in for a lesson nobody wrote yet, in one line. Null when every one of them opens. */
function useUnwritten({ lessons, source }: Course): string | null {
  const t = useExtracted();

  if (lessons.length > 0 && lessons.every(({ id }) => id !== null)) {
    return null;
  }

  if (source === "law") {
    return t({
      description:
        "Over the lessons of a course on a law whose lessons we haven't finished writing.",
      message: "We’re still writing these lessons.",
    });
  }

  if (source === "library") {
    return t({
      description: "Over the lessons of one of our courses, when some of them aren't written yet.",
      message: "We write what’s missing when you give it to your team.",
    });
  }

  return t({
    description: "Over the lessons a new course would have, before anybody wrote them.",
    message:
      "We write it for your team, from official sources or your own documents. You read it before anybody gets it.",
  });
}

/** The lessons behind a sentence. Each one that's written opens, whole, with no account. */
export function TriedCourse(course: Course) {
  const unwritten = useUnwritten(course);

  return (
    <div className="flex flex-col gap-6">
      {unwritten && <p className="text-reading leading-relaxed text-balance">{unwritten}</p>}
      {course.lessons.length > 0 && (
        <ListGroup as="ol">
          {course.lessons.map((lesson, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- Two lessons can have one name, and the list never moves.
            <li key={index}>
              <LessonRow {...lesson} />
            </li>
          ))}
        </ListGroup>
      )}
    </div>
  );
}
