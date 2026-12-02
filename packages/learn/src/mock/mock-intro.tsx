"use client";

import { type ChallengeView } from "@zoonk/core/checkpoints/challenge-contract";
import { getBreakEven } from "@zoonk/core/exams/scoring/net-score";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { DateLeaf } from "@zoonk/ui/components/date-leaf";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { CalendarCogIcon, EyeOffIcon, PenLineIcon, ScaleIcon, TimerIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { Callout } from "../_components/callout";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { StepCard, StepTitle } from "../_components/step-card";
import { daysBetween } from "../_utils/iso-date";
import { useAppLocale } from "../_utils/locale";
import { useFormatShare } from "../_utils/percent";
import { useFormatDuration, useFormatTimeOfDay } from "../_utils/time-format";
import { useChallengeScreen } from "../challenge/challenge-context";
import { useQuestionsFact } from "../challenge/challenge-intro-parts";
import { AreaDot, getAreaSubjects } from "../exam/exam-areas";
import { ExamSheetRow } from "../exam/exam-sheet-row";
import { DurationBar } from "./duration-bar";
import { MockSchedule } from "./mock-schedule";

function describeTasks(tasks: ChallengeView["written"][number]["tasks"]): string {
  return tasks
    .map((task) => (task.count === null ? task.description : `${task.count} × ${task.description}`))
    .join(FACT_SEPARATOR);
}

function useAskedWritten() {
  const { challenge } = useChallengeScreen();
  return challenge.written.filter((part) => part.asked);
}

function MockSections() {
  const t = useExtracted();
  const duration = useFormatDuration();
  const { challenge } = useChallengeScreen();
  const written = useAskedWritten();

  return (
    <ListGroup>
      {challenge.sections.map((section) => (
        <ListRow key={section.index}>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle>{section.name ?? t("Questions")}</ListRowTitle>
              {section.tools && (
                <span className="text-muted-foreground text-xs">{section.tools}</span>
              )}
            </ListRowContent>
            <ListRowTrailing>
              {t("{count, plural, one {# question} other {# questions}} · {time}", {
                count: section.questions,
                time: duration(section.minutes),
              })}
            </ListRowTrailing>
          </ListRowBody>
        </ListRow>
      ))}
      {written.map((part) => (
        <ListRow key={part.name}>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle>{part.name}</ListRowTitle>
              <span className="text-muted-foreground text-xs">{describeTasks(part.tasks)}</span>
            </ListRowContent>
            {part.minutes !== null && <ListRowTrailing>{duration(part.minutes)}</ListRowTrailing>}
          </ListRowBody>
        </ListRow>
      ))}
    </ListGroup>
  );
}

/** A scheduled mock is the exam or half of it. */
function useShapeName(): string {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const [section] = challenge.sections;
  // A day's name would list parts it may not ask, so only a one-subject mock is named.
  const oneSubject =
    challenge.sections.length === 1 &&
    challenge.written.length === 0 &&
    !challenge.leftOut.some((part) => part.part === "writtenInFull");

  if (oneSubject && section?.name) {
    return section.name;
  }

  return challenge.fullLength ? t("Full length") : t("Half length");
}

function ShapeMarks() {
  const format = useFormatter();
  const written = useAskedWritten();
  const { challenge } = useChallengeScreen();
  const areas = challenge.sections.flatMap(({ name }) => (name ? [name] : []));
  const subjects = getAreaSubjects(areas);

  if (areas.length < 2 && written.length === 0) {
    return null;
  }

  return (
    <span className="flex items-center gap-1.5">
      {areas.length > 1 &&
        areas.map((area) => <AreaDot key={area} subject={subjects.get(area) ?? "general"} />)}
      {written.length > 0 && (
        <PenLineIcon aria-hidden="true" className="text-muted-foreground size-3.5" />
      )}
      <span className="sr-only">
        {format.list([...areas, ...written.map(({ name }) => name)], { type: "conjunction" })}
      </span>
    </span>
  );
}

function ShapeRowBody() {
  const duration = useFormatDuration();
  const questions = useQuestionsFact();
  const name = useShapeName();
  const { challenge } = useChallengeScreen();
  const { minutes } = challenge;

  return (
    <>
      <ListRowLeading>
        <ListRowIcon className="text-warning">
          <TimerIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowBody className="flex-nowrap *:first:max-w-none">
        <ListRowContent className="gap-2.5">
          <ListRowTitle className="flex items-center gap-2.5 font-normal">
            <span className="min-w-0">{name}</span>
            <ShapeMarks />
          </ListRowTitle>
          {minutes !== null && (
            <DurationBar
              longest={challenge.fullLength ? minutes : minutes * 2}
              minutes={minutes}
              strong
            />
          )}
        </ListRowContent>
        <ListRowTrailing className="flex-col items-end gap-1.5">
          {challenge.questions !== null && challenge.questions > 0 && (
            <span>{questions(challenge.questions)}</span>
          )}
          {minutes !== null && <span>{duration(minutes)}</span>}
        </ListRowTrailing>
      </ListRowBody>
    </>
  );
}

/** Several parts open in a sheet that lists each one's size, tools and tasks. */
function ShapeRow() {
  const name = useShapeName();
  const written = useAskedWritten();
  const { challenge } = useChallengeScreen();

  if (challenge.sections.length + written.length <= 1) {
    return (
      <ListRow>
        <ShapeRowBody />
      </ListRow>
    );
  }

  return (
    <ExamSheetRow row={<ShapeRowBody />} title={name}>
      <MockSections />
    </ExamSheetRow>
  );
}

function ChangeDateRow() {
  const t = useExtracted();
  const { challenge, start } = useChallengeScreen();

  const movable =
    challenge.access !== "plusRequired" &&
    challenge.date !== null &&
    (challenge.status === "ready" ||
      challenge.status === "upcoming" ||
      challenge.status === "waiting");

  if (!movable) {
    return null;
  }

  return (
    <MockSchedule
      disabled={start.busy}
      planItemId={challenge.planItemId}
      trigger={<ListRowButton />}
    >
      <ListRowLeading>
        <ListRowIcon>
          <CalendarCogIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className="font-normal">{t("Change date")}</ListRowTitle>
        </ListRowContent>
      </ListRowBody>
    </MockSchedule>
  );
}

function DaysReadout({ days }: { days: number }) {
  const t = useExtracted();

  if (days <= 1) {
    return <p className="text-readout text-4xl">{days === 1 ? t("Tomorrow") : t("Today")}</p>;
  }

  return (
    <p>
      <BigQuantity className="text-6xl">
        {t("{days, plural, one {# day} other {# days}}", { days })}
      </BigQuantity>
    </p>
  );
}

/** The day it opens, drawn as a leaf beside how far off it is. */
function MockWhen() {
  const t = useExtracted();
  const locale = useAppLocale();
  const clockTime = useFormatTimeOfDay();
  const { challenge } = useChallengeScreen();
  const open = challenge.status === "ready" || challenge.status === "started";

  if (!challenge.date || challenge.status === "done") {
    return null;
  }

  const days = Math.max(0, daysBetween(challenge.today, challenge.date));
  const time = challenge.startTime ? clockTime(challenge.startTime) : null;

  return (
    <div className="flex items-center gap-6" data-slot="mock-when">
      <DateLeaf isoDate={challenge.date} locale={locale} size="page" soon={days <= 1} />
      <div className="flex min-w-0 flex-col gap-2">
        <DaysReadout days={days} />
        {time && (
          <p className="text-muted-foreground font-mono text-sm tabular-nums">
            {open ? time : t("Opens {time}", { time })}
          </p>
        )}
      </div>
    </div>
  );
}

function PenaltyRule() {
  const t = useExtracted();
  const formatShare = useFormatShare();
  const { challenge } = useChallengeScreen();

  if (challenge.wrongPenalty === 1) {
    return t(
      "A wrong answer cancels a right one, so leave a statement blank when you're not sure.",
    );
  }

  return t({
    description: '{share} and {breakEven} are percentages, like "25%".',
    message:
      "A wrong answer costs {share} of a right one, so leave a question blank when you're less than {breakEven} sure.",
    values: {
      breakEven: formatShare(getBreakEven(challenge.wrongPenalty)),
      share: formatShare(challenge.wrongPenalty),
    },
  });
}

/** Said once the mock can start; before then the page only says when and how big it is. */
function MockRule() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const open = challenge.status === "ready" || challenge.status === "started";

  if (challenge.netScored) {
    return (
      <Callout>
        <ScaleIcon aria-hidden="true" />
        <p>
          <PenaltyRule />
        </p>
      </Callout>
    );
  }

  return open ? (
    <Callout>
      <EyeOffIcon aria-hidden="true" />
      <p>{t("You see your result at the end.")}</p>
    </Callout>
  ) : null;
}

export function MockIntro() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();

  return (
    <StepCard className="gap-8">
      <MockWhen />
      <StepTitle>{t("Mock exam {number}", { number: String(challenge.number ?? 1) })}</StepTitle>
      <ListGroup className="w-full">
        <ShapeRow />
        <ChangeDateRow />
      </ListGroup>
      <MockRule />
    </StepCard>
  );
}
