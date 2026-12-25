import { getLessonEditPath, getPointsPath } from "@/lib/training-paths";
import { type seeTraining } from "@zoonk/core/teams/trainings/see-training";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Surface } from "@zoonk/learn/_components/surface";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { Spinner } from "@zoonk/ui/components/spinner";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { CourseChapters } from "./course-chapters";
import { PartMark } from "./course-part";
import { CoursePractice, type Situations } from "./course-practice";
import { CourseQuestion } from "./course-question";
import { CourseSigning, DocumentToSign, type SignableDocument } from "./course-signing";
import { CourseTest } from "./course-test";
import { isOnItsWay } from "./is-on-its-way";
import { NotChecked, waitsForCheck } from "./not-checked";
import { OpenPointsWords } from "./open-points-words";
import { SourceRows } from "./source-rows";
import { type WritingCost } from "./writing-price";

export type SeenTraining = z.output<typeof seeTraining.output>;
export type SeenEdition = SeenTraining["editions"][number];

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
            <PartMark isRead={false} writing={failed ? "failed" : "written"}>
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
        <ListGroup className="empty:hidden">{start}</ListGroup>
        <DraftChapters
          company={company}
          edition={{ ...edition, lessons: taught }}
          trainingId={trainingId}
        />
        <ListGroup className="empty:hidden">{end}</ListGroup>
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

function Naming({ hasDocuments }: { hasDocuments: boolean }) {
  const t = useExtracted();

  return (
    <p className="flex items-center gap-3 font-medium" role="status">
      <Spinner aria-hidden="true" />
      {hasDocuments ? t("Reading your files…") : t("Planning the lessons…")}
    </p>
  );
}

function StillOpen({ company, training }: { company: string; training: SeenTraining }) {
  const t = useExtracted();
  const { editions, id: trainingId, left, questions } = training;
  const open = questions.filter(({ answer }) => answer === null);
  const isGoing = editions[0]?.isGoing === true;
  const isWaiting = waitsForCheck(training);
  const points = left.isUnchecked ? 0 : left.openPoints;

  if (!isGoing && !isWaiting && points === 0 && open.length === 0) {
    return null;
  }

  return (
    <Surface className="px-4 sm:px-5">
      <ListGroup>
        {isWaiting && <NotChecked />}
        {isGoing && (
          <ListRow role="status">
            <ListRowIcon>
              <Spinner aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent className="py-3">
              <ListRowTitle className="text-base">{t("Getting ready…")}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        )}
        {points > 0 && (
          <ListRowLink href={getPointsPath({ company, trainingId })}>
            <ListRowIcon>
              <CircleAlertIcon className="text-warning" />
            </ListRowIcon>
            <ListRowContent className="py-3">
              <ListRowTitle className="text-base">
                <OpenPointsWords count={points} isLaw={left.isLaw} />
              </ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        )}
        {open.map((question) => (
          <CourseQuestion
            company={company}
            key={question.id}
            question={question}
            trainingId={trainingId}
          />
        ))}
      </ListGroup>
    </Surface>
  );
}

function WrittenFrom({
  company,
  training: { documents, official },
}: {
  company: string;
  training: SeenTraining;
}) {
  const t = useExtracted();

  if (documents.length === 0 && official === null) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Title over the documents a course was written from.",
          message: "Written from",
        })}
      </PageSectionTitle>
      <ListGroup>
        <SourceRows company={company} documents={documents} official={official} />
      </ListGroup>
    </PageSection>
  );
}

export function CourseDraft({
  company,
  cost,
  signable,
  situations,
  training,
}: {
  company: string;
  cost: WritingCost;
  signable: readonly SignableDocument[];
  situations: Situations;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const { documents, editions, id, isOwn, isRequired, policy } = training;
  const [first] = editions;

  if (!first) {
    return policy && <DocumentToSign company={company} policy={policy} trainingId={id} />;
  }

  const isNaming = first.naming === "going";

  const isGoing =
    first.isGoing ||
    first.lessons.some((lesson) => lesson.id !== training.test?.id && isOnItsWay(lesson));

  return (
    <>
      {isNaming ? (
        <Naming hasDocuments={documents.length > 0} />
      ) : (
        <>
          {first.lessons.length > 0 && <StillOpen company={company} training={training} />}
          {first.lessons.length > 0 ? (
            <DraftLessons
              company={company}
              edition={first}
              end={
                !isRequired &&
                !isGoing && (
                  <>
                    {isOwn && <CourseTest company={company} cost={cost} training={training} />}
                    <CourseSigning company={company} documents={signable} training={training} />
                  </>
                )
              }
              start={
                !isRequired && (
                  <CoursePractice company={company} situations={situations} training={training} />
                )
              }
              testId={training.test?.id}
              trainingId={id}
            />
          ) : (
            <p>
              {first.naming === "failed"
                ? t("This couldn’t be written.")
                : t("There’s nothing in it yet.")}
            </p>
          )}
          {!isGoing && <WrittenFrom company={company} training={training} />}
        </>
      )}
      {isGoing && <RefreshUntilReady again={t("Check again")} />}
    </>
  );
}
