import { getPointsPath } from "@/lib/training-paths";
import { type seeTraining } from "@zoonk/core/teams/trainings/see-training";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Surface } from "@zoonk/learn/_components/surface";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { Spinner } from "@zoonk/ui/components/spinner";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { AddLesson } from "./add-lesson";
import { CoursePractice, type Situations } from "./course-practice";
import { CourseQuestion } from "./course-question";
import { CourseSigning, DocumentToSign, type SignableDocument } from "./course-signing";
import { CourseTest } from "./course-test";
import { DraftLessons } from "./draft-lessons";
import { isOnItsWay } from "./is-on-its-way";
import { NotChecked, waitsForCheck } from "./not-checked";
import { OpenPointsWords } from "./open-points-words";
import { SourceRows } from "./source-rows";
import { type WritingCost } from "./writing-price";

export type SeenTraining = z.output<typeof seeTraining.output>;
export type SeenEdition = SeenTraining["editions"][number];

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

/** A course people have changes for all of them at once, so a lesson that's still empty never goes in one. */
function mayAddLesson(
  { editions, isOwn, isRequired, state }: SeenTraining,
  cost: WritingCost,
): boolean {
  return (
    isOwn &&
    !isRequired &&
    state === "draft" &&
    editions[0]?.naming === "done" &&
    cost.kind !== "noPlan"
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

  const addLesson = !isGoing && mayAddLesson(training, cost) && (
    <AddLesson company={company} trainingId={id} />
  );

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
                    {addLesson}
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
            (addLesson && <ListGroup as="ul">{addLesson}</ListGroup>) || (
              <p>
                {first.naming === "failed"
                  ? t("This couldn’t be written.")
                  : t("There’s nothing in it yet.")}
              </p>
            )
          )}
          {!isGoing && <WrittenFrom company={company} training={training} />}
        </>
      )}
      {isGoing && <RefreshUntilReady again={t("Check again")} />}
    </>
  );
}
