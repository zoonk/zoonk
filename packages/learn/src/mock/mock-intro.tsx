"use client";

import { type ChallengeView } from "@zoonk/core/checkpoints/challenge-contract";
import { getBreakEven } from "@zoonk/core/exams/scoring/net-score";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { EyeOffIcon, ScaleIcon, TimerIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { Callout } from "../_components/callout";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { SheetRow } from "../_components/sheet-row";
import { StepCard, StepTitle } from "../_components/step-card";
import { useFormatShare } from "../_utils/percent";
import { useFormatDuration } from "../_utils/time-format";
import { useChallengeScreen } from "../challenge/challenge-context";
import { useQuestionsFact } from "../challenge/challenge-intro-parts";
import { DurationBar } from "./duration-bar";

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
              <ListRowTitle>
                {section.name ??
                  t({
                    description:
                      "[question-label] Label for the questions in a section or answer sheet.",
                    message: "Questions",
                  })}
              </ListRowTitle>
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

/** What the mock asks, in words under its name, as the chooser names an option's subjects. */
function ShapeSubjects() {
  const format = useFormatter();
  const written = useAskedWritten();
  const { challenge } = useChallengeScreen();
  const areas = challenge.sections.flatMap(({ name }) => (name ? [name] : []));

  if (areas.length < 2 && written.length === 0) {
    return null;
  }

  return (
    <ListRowDescription>
      {format.list([...areas, ...written.map(({ name }) => name)], { type: "conjunction" })}
    </ListRowDescription>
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
      <ListRowLeading className="mt-(--row-pad) h-5 self-start">
        <ListRowIcon className="text-warning">
          <TimerIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowBody className="items-start *:first:max-w-none">
        <ListRowContent className="gap-2.5">
          <ListRowTitle className="font-normal">{name}</ListRowTitle>
          <ShapeSubjects />
          {minutes !== null && (
            <DurationBar
              longest={challenge.fullLength ? minutes : minutes * 2}
              minutes={minutes}
              strong
            />
          )}
        </ListRowContent>
        <ListRowTrailing className="stacked:flex-row stacked:flex-wrap stacked:gap-x-3 flex-col items-end gap-0.5 leading-5">
          {challenge.questions !== null && challenge.questions > 0 && (
            <span>{questions(challenge.questions)}</span>
          )}
          {minutes !== null && <span>{duration(minutes)}</span>}
        </ListRowTrailing>
      </ListRowBody>
    </>
  );
}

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
    <SheetRow label={<ShapeRowBody />} title={name}>
      <MockSections />
    </SheetRow>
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
      <StepTitle>{t("Mock exam {number}", { number: String(challenge.number ?? 1) })}</StepTitle>
      <ListGroup className="w-full">
        <ShapeRow />
      </ListGroup>
      <MockRule />
    </StepCard>
  );
}
