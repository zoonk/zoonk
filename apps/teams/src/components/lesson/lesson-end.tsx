"use client";

import { useCompany } from "@/components/app/company-context";
import { TeamsLink } from "@/components/app/teams-link";
import { QuietLine } from "@/components/practice/practice-parts";
import { getCompanyPath } from "@/lib/company-paths";
import { getOwnCoursePath, toOwnZoonk } from "@/lib/own-zoonk";
import { type FinishedLesson } from "@zoonk/core/teams/lessons/finish-lesson";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Stage, StageObject, StageTitle } from "@zoonk/learn/_components/stage";
import { TaskActionBar, TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { FailedMoment } from "@zoonk/learn/session/failed-moment";
import { PendingMoment } from "@zoonk/learn/session/pending-moment";
import { type LessonEndSlotProps } from "@zoonk/player/lesson/lesson-player-context";
import { AwardIcon, EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DidItHelp } from "./did-it-help";
import { EndPicture, EndStops } from "./end-picture";
import { type EndPlace, useNext } from "./use-next";

/** It never leaves this screen. */
function Missed({ missed }: Pick<FinishedLesson, "missed">) {
  const t = useExtracted();

  return missed.length > 0 ? (
    <section className="flex flex-col gap-2">
      <ListGroup as="ul">
        {missed.map(({ answer, question }) => (
          <li key={question}>
            <ListRow>
              <ListRowContent className="py-3">
                <ListRowTitle>{question}</ListRowTitle>
                {answer && <ListRowDescription>{answer}</ListRowDescription>}
              </ListRowContent>
            </ListRow>
          </li>
        ))}
      </ListGroup>
      <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>
        {t({
          description: "Under the questions somebody missed in a test at work.",
          message: "Only you see these",
        })}
      </QuietLine>
    </section>
  ) : null;
}

function EndAction({
  finished,
  onTryAgain,
  place,
}: {
  finished: FinishedLesson;
  onTryAgain: () => void;
  place: EndPlace;
}) {
  const t = useExtracted();
  const next = useNext({ finished, place });

  if (finished.passed === false) {
    return (
      <EnterButton onClick={onTryAgain}>
        <TaskActionLabel>{t("Try again")}</TaskActionLabel>
      </EnterButton>
    );
  }

  return (
    <EnterLink href={next?.href ?? getCompanyPath(place.company)} link={TeamsLink}>
      <TaskActionLabel>
        {next?.label ??
          t({
            description:
              "[button] Leaves a finished lesson for the first page of the company's app.",
            message: "Done",
          })}
      </TaskActionLabel>
    </EnterLink>
  );
}

function useEndTitle({ finished, place }: { finished: FinishedLesson; place: EndPlace }): string {
  const t = useExtracted();
  const isCourseDone = !finished.next && finished.waitsFor.length === 0;

  if (finished.passed === false) {
    return t({
      description:
        "[goal-status] Title after a test at work that wasn't enough to pass. They try again.",
      id: "notYet",
      message: "Not yet",
    });
  }

  if (isCourseDone) {
    return t({
      description: "Title at the end of a course's last part. {title} is the course.",
      message: "You finished {title}",
      values: { title: place.courseTitle },
    });
  }

  return finished.passed
    ? t({ description: "Title after passing a test at work.", message: "You passed" })
    : place.lessonTitle;
}

function KeepGoing({ keepGoing }: { keepGoing: NonNullable<FinishedLesson["keepGoing"]> }) {
  const t = useExtracted();
  const open = useCompany();

  return open ? (
    <ListGroup>
      <ListRowLink
        href={toOwnZoonk(open.ownZoonkUrl, getOwnCoursePath(keepGoing))}
        prefetch={false}
      >
        <ListRowContent>
          <ListRowTitle>
            {t({
              description:
                "Row at the end of a course somebody took at work: opens the rest of it on their private Zoonk.",
              message: "Keep going by yourself",
            })}
          </ListRowTitle>
          <ListRowDescription>{t("What you did here doesn’t show there")}</ListRowDescription>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  ) : null;
}

/** The first time only: what it says holds for every lesson after. */
function WhoSees() {
  const t = useExtracted();
  const open = useCompany();

  return (
    open && (
      <p className="text-muted-foreground text-sm text-balance">
        {t({
          description:
            "Once, at the end of the first lesson somebody takes at work. {company} is the company's name.",
          message: "{company} sees that you finished, never your answers.",
          values: { company: open.current.name },
        })}
      </p>
    )
  );
}

function Certificate({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <ListGroup>
      <ListRowLink href={getCompanyPath(company, "/courses/certificates")}>
        <ListRowIcon>
          <AwardIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {t({
              description: "At the end of a course that gives a certificate: opens it.",
              message: "Your certificate",
            })}
          </ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}

/** No score, no prize and nothing to come back for. */
function LessonEnd({
  finished,
  onTryAgain,
  place,
}: {
  finished: FinishedLesson;
  onTryAgain: () => void;
  place: EndPlace;
}) {
  const title = useEndTitle({ finished, place });
  const { isFirst, keepGoing, missed, next, passed, proofId, stops, waitsFor } = finished;
  const isCourseDone = passed !== false && !next && waitsFor.length === 0;

  return (
    <>
      <Stage>
        <StageObject>
          <EndPicture
            isDone={passed !== false}
            picture={stops.find(({ id }) => id === place.lessonId)?.picture ?? null}
          />
        </StageObject>
        <StageTitle>{title}</StageTitle>
        <div className="row-start-5 mt-8 flex w-full flex-col items-center gap-8">
          {stops.length > 1 && <EndStops at={place.lessonId} stops={stops} />}
          {isFirst && <WhoSees />}
          <div className="flex w-full flex-col gap-8 text-start empty:hidden">
            {passed !== null && <Missed missed={missed} />}
            {isCourseDone && proofId && <Certificate company={place.company} />}
            {isCourseDone && <DidItHelp company={place.company} givenId={place.givenId} />}
            {isCourseDone && keepGoing && <KeepGoing keepGoing={keepGoing} />}
          </div>
        </div>
      </Stage>
      <TaskActionBar>
        <TaskActions>
          <EndAction finished={finished} onTryAgain={onTryAgain} place={place} />
        </TaskActions>
      </TaskActionBar>
    </>
  );
}

export function renderLessonEnd({
  completion,
  onRetry,
  finished,
  ...props
}: Omit<React.ComponentProps<typeof LessonEnd>, "finished"> &
  Pick<LessonEndSlotProps, "completion" | "onRetry"> & { finished: FinishedLesson | null }) {
  if (completion.status === "failed") {
    return <FailedMoment failures={completion.failures} onRetry={onRetry} />;
  }

  return finished && completion.status === "saved" ? (
    <LessonEnd finished={finished} {...props} />
  ) : (
    <LessonEndWait />
  );
}

function LessonEndWait() {
  const t = useExtracted();
  return <PendingMoment action={t("Next lesson")} />;
}
