import { getLessonEditPath, getPointsPath } from "@/lib/training-paths";
import { type seeTraining } from "@zoonk/core/teams/trainings/see-training";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { Surface } from "@zoonk/learn/_components/surface";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { Spinner } from "@zoonk/ui/components/spinner";
import { CircleAlertIcon, ExternalLinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { CoursePractice, type Situations } from "./course-practice";
import { CourseQuestion } from "./course-question";
import { CourseSigning, DocumentToSign, type SignableDocument } from "./course-signing";
import { CourseTest } from "./course-test";
import { OpenPointsWords } from "./open-points-words";
import { type WritingCost } from "./writing-price";

export type SeenTraining = z.output<typeof seeTraining.output>;
export type SeenEdition = SeenTraining["editions"][number];
type Lesson = SeenEdition["lessons"][number];

function LessonMark({ lesson: { isRead, writing }, place }: { lesson: Lesson; place: number }) {
  const t = useExtracted();

  if (writing === "writing") {
    return <Spinner aria-label={t("Being written")} />;
  }

  if (writing === "failed") {
    return (
      <CircleAlertIcon aria-label={t("Couldn’t be written")} className="text-warning size-4" />
    );
  }

  return isRead ? (
    <StatusMark
      label={t({ description: "Somebody opened this lesson.", message: "Read" })}
      status="done"
    />
  ) : (
    <span className="text-muted-foreground font-mono text-xs">{place}</span>
  );
}

/** Its lessons in order, each with whether somebody opened it. Nobody can say yes to one they didn't read. */
export function DraftLessons({
  company,
  edition: { lessons },
  end,
  start,
  testId,
  trainingId,
}: {
  company: string;
  edition: SeenEdition;
  /** What it asks for after its lessons. */
  end?: React.ReactNode;
  /** The practice that opens it. */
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
          <ListRowLink
            end={
              <ListRowTrailing>
                {lesson.writing === "written" &&
                  t("{minutes} min", { minutes: String(lesson.minutes) })}
                <RowChevron />
              </ListRowTrailing>
            }
            href={getLessonEditPath({ company, lessonId: lesson.id, trainingId })}
          >
            <ListRowLeading>
              <LessonMark lesson={lesson} place={index + 1} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{lesson.title}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        </li>
      ))}
      {end}
    </ListGroup>
  );
}

/** While its documents are read and its lessons named, there's nothing else to show. */
function Naming({ hasDocuments }: { hasDocuments: boolean }) {
  const t = useExtracted();

  return (
    <p className="flex items-center gap-3 font-medium" role="status">
      <Spinner aria-hidden="true" />
      {hasDocuments ? t("Reading your files…") : t("Planning the lessons…")}
    </p>
  );
}

/** What's still open before anybody gets it: what its documents say that it doesn't, and what only they know. */
function StillOpen({ company, training }: { company: string; training: SeenTraining }) {
  const { documents, id: trainingId, left, questions } = training;
  const open = questions.filter(({ answer }) => answer === null);

  if (left.openPoints === 0 && open.length === 0) {
    return null;
  }

  return (
    <Surface className="px-4 sm:px-5">
      <ListGroup>
        {left.openPoints > 0 && (
          <ListRowLink href={getPointsPath({ company, trainingId })}>
            <ListRowIcon>
              <CircleAlertIcon className="text-warning" />
            </ListRowIcon>
            <ListRowContent className="py-3">
              <ListRowTitle className="text-base">
                <OpenPointsWords count={left.openPoints} files={documents.length} />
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

/** Its files by name, or the laws and guidelines we wrote it from when it had none. Nothing else was read for it. */
export function WrittenFrom({ documents, official }: Pick<SeenTraining, "documents" | "official">) {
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
      <ul className="text-muted-foreground flex flex-col gap-2 text-sm">
        {documents.map(({ id, title }) => (
          <li key={id}>{title}</li>
        ))}
        {official?.map(({ title, url }) => (
          <li key={title}>
            {url ? (
              <a
                className="hover:text-foreground underline underline-offset-4"
                href={url}
                rel="noreferrer"
                target="_blank"
              >
                {title}
                <ExternalLinkIcon aria-hidden="true" className="ms-1.5 inline size-3.5" />
              </a>
            ) : (
              title
            )}
          </li>
        ))}
        {official?.length === 0 && (
          <li>
            {t({
              description:
                "Under “Written from”, for a course with no file, when no official text on it was found or could be read.",
              message: "No official text. Check that every lesson is right.",
            })}
          </li>
        )}
      </ul>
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
  const { documents, editions, id, isOwn, isRequired, left, official, policy } = training;
  const [first] = editions;

  if (!first) {
    return policy && <DocumentToSign company={company} policy={policy} trainingId={id} />;
  }

  const isNaming = first.naming === "going";

  const isGoing =
    isNaming ||
    (first.lessons.length > 0 && left.isUnchecked && documents.length > 0) ||
    first.lessons.some(
      ({ id: lessonId, writing }) =>
        lessonId !== training.test?.id && (writing === "writing" || writing === "notStarted"),
    );

  return (
    <>
      {isNaming ? (
        <Naming hasDocuments={documents.length > 0} />
      ) : (
        <>
          <StillOpen company={company} training={training} />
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
                ? t("This couldn’t be written. Nothing was charged.")
                : t("There’s nothing in it yet.")}
            </p>
          )}
          {!isGoing && <WrittenFrom documents={documents} official={official} />}
        </>
      )}
      {isGoing && <RefreshUntilReady again={t("Check again")} />}
    </>
  );
}
