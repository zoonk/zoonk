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
export function DraftLessons({
  company,
  edition: { isReady, lessons },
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
  const t = useExtracted();
  const taught = lessons.filter(({ id }) => id !== testId);

  return (
    <ListGroup as="ol">
      {start}
      {taught.map((lesson, index) => (
        <li key={lesson.id}>
          <ListRowLink href={getLessonEditPath({ company, lessonId: lesson.id, trainingId })}>
            <ListRowLeading>
              {/* Whether somebody read it counts until the yes. After that a check would say people finished it. */}
              <PartMark
                isRead={lesson.isRead && (lesson.isUnsure || !isReady)}
                isUnsure={lesson.isUnsure}
                writing={lesson.writing}
              >
                <span className="text-muted-foreground font-mono text-xs">{index + 1}</span>
              </PartMark>
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{lesson.title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              {lesson.writing === "written" &&
                t("{minutes} min", { minutes: String(lesson.minutes) })}
            </ListRowTrailing>
          </ListRowLink>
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
