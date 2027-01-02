import { getLessonEditPath } from "@/lib/training-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useExtracted } from "next-intl";
import { CourseChapters } from "./course-chapters";
import { PartMark } from "./course-part";
import { isOnItsWay } from "./is-on-its-way";
import { type SeenEdition } from "./seen-training";

/**
 * Nobody can say yes to a lesson they didn't read, so until then each shows whether somebody did.
 */
function DraftLesson({
  company,
  isReady,
  lesson: { id, isRead, isUnsure, minutes, title, writing },
  place,
  trainingId,
}: {
  company: string;
  isReady: boolean;
  lesson: SeenEdition["lessons"][number];
  place: number;
  trainingId: string;
}) {
  const t = useExtracted();

  return (
    <ListRowLink href={getLessonEditPath({ company, lessonId: id, trainingId })}>
      <ListRowLeading>
        {/* Whether somebody read it counts until the yes. After that a check would say people finished it. */}
        <PartMark isRead={isRead && (isUnsure || !isReady)} isUnsure={isUnsure} writing={writing}>
          <span className="text-muted-foreground font-mono text-xs">{place}</span>
        </PartMark>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        {(writing === "written" || writing === "asTheyGo") &&
          t("{minutes} min", { minutes: String(minutes) })}
      </ListRowTrailing>
    </ListRowLink>
  );
}

/** A chapter with a lesson that couldn't be written says so, and is open. */
function DraftChapters({
  edition: { chapters, isReady, lessons },
  ...inCourse
}: {
  company: string;
  edition: SeenEdition;
  trainingId: string;
}) {
  const t = useExtracted();

  return (
    <CourseChapters
      chapters={chapters.map(({ id, title }, index) => {
        const its = lessons.filter(({ chapterId }) => chapterId === id);
        const failed = its.some(({ writing }) => writing === "failed");
        const going = its.some((lesson) => isOnItsWay(lesson)) ? "writing" : "written";

        return {
          children: its.map((lesson, place) => (
            <DraftLesson
              isReady={isReady}
              key={lesson.id}
              lesson={lesson}
              place={place + 1}
              {...inCourse}
            />
          )),
          id,
          isOpen: failed,
          mark: (
            <PartMark isRead={false} writing={failed ? "failed" : going}>
              <span className="text-muted-foreground font-mono text-xs">{index + 1}</span>
            </PartMark>
          ),
          title,
          value: t("{count, plural, one {# lesson} other {# lessons}}", { count: its.length }),
        };
      })}
    />
  );
}

export function DraftLessons({
  company,
  edition,
  end,
  start,
  testId,
  trainingId,
}: {
  company: string;
  edition: SeenEdition;
  end?: React.ReactNode;
  start?: React.ReactNode;
  /** Its test, whose own row is in `end`. */
  testId?: string;
  trainingId: string;
}) {
  const { chapters, isReady, lessons } = edition;
  const taught = lessons.filter(({ id }) => id !== testId);

  if (chapters.length > 1) {
    return (
      <>
        <ListGroup as="ul" className="empty:hidden">
          {start}
        </ListGroup>
        <DraftChapters
          company={company}
          edition={{ ...edition, lessons: taught }}
          trainingId={trainingId}
        />
        <ListGroup as="ul" className="empty:hidden">
          {end}
        </ListGroup>
      </>
    );
  }

  return (
    <ListGroup as="ol">
      {start}
      {taught.map((lesson, index) => (
        <li key={lesson.id}>
          <DraftLesson
            company={company}
            isReady={isReady}
            lesson={lesson}
            place={index + 1}
            trainingId={trainingId}
          />
        </li>
      ))}
      {end}
    </ListGroup>
  );
}
