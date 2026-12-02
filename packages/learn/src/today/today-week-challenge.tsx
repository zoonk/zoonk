"use client";

import { type TodayView } from "@zoonk/core/view-models/today/get-today-view";
import { Trickster } from "@zoonk/ui/components/trickster";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted } from "next-intl";
import { KindDot, KindMark } from "../_components/kind-tile";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { useFormatWeekday } from "../_utils/iso-date";
import { toLabelCase } from "../_utils/label-case";
import { useFormatDuration } from "../_utils/time-format";
import { useTodayScreen } from "./today-context";

export type Challenge = NonNullable<TodayView["weeklyChallenge"]>;

export function isSameDay(a: Date, b: Date | null): boolean {
  return b !== null && a.getTime() === b.getTime();
}

/** A mock the learner's plan doesn't include leaves its day to a full review of every topic. */
function isFullReview(challenge: Challenge): boolean {
  return challenge.kind === "mock" && challenge.access === "plusRequired";
}

type WeeklyKind = "challenge" | "conversation" | "mock";

/** The week's item by what the learner does: a mock exam, a conversation or a Trickster fight. */
export function getChallengeEventKind(challenge: Pick<Challenge, "call" | "kind">): WeeklyKind {
  if (challenge.kind === "mock") {
    return "mock";
  }

  return challenge.call ? "conversation" : "challenge";
}

export function getChallengeKind(challenge: Challenge): WeeklyKind | "review" {
  return isFullReview(challenge) ? "review" : getChallengeEventKind(challenge);
}

/** The week's item, named by what the learner does. */
export function useWeeklyName() {
  const t = useExtracted();

  return (challenge: Pick<Challenge, "call" | "kind">): string => {
    switch (getChallengeEventKind(challenge)) {
      case "mock":
        return t("Mock exam");
      case "conversation":
        return t("Conversation");
      case "challenge":
        return t("The Trickster");
      default:
        return t("The Trickster");
    }
  };
}

export function useChallengeDayName() {
  const t = useExtracted();

  return (challenge: Challenge): string => {
    if (isFullReview(challenge)) {
      return t("review");
    }

    switch (getChallengeEventKind(challenge)) {
      case "mock":
        return t("mock exam");
      case "conversation":
        return t("conversation");
      case "challenge":
        return t("the Trickster");
      default:
        return t("the Trickster");
    }
  };
}

export function useWeekdayLabel() {
  const formatWeekday = useFormatWeekday();
  return (date: Date) => toLabelCase(formatWeekday(date));
}

/** The Trickster wears his own face; a mock or a conversation its kind's mark. */
export function WeeklyMark({ challenge }: { challenge: Pick<Challenge, "call" | "kind"> }) {
  const kind = getChallengeEventKind(challenge);

  return kind === "challenge" ? (
    <Trickster className="size-4" view="face" />
  ) : (
    <KindMark kind={kind} />
  );
}

function ChallengeLine({ facts, name }: { facts: string; name: string }) {
  return (
    <ListRowContent>
      <ListRowTitle>{name}</ListRowTitle>
      <ListRowDescription>{facts}</ListRowDescription>
    </ListRowContent>
  );
}

function FullReviewRow({ date }: { date: Date }) {
  const t = useExtracted();
  const weekdayLabel = useWeekdayLabel();

  return (
    <ListRow>
      <ListRowLeading>
        <KindDot kind="review" />
      </ListRowLeading>
      <ChallengeLine
        facts={[weekdayLabel(date), t("every topic")].join(FACT_SEPARATOR)}
        name={t("Review")}
      />
    </ListRow>
  );
}

export function ChallengeRow({ challenge, date }: { challenge: Challenge; date: Date }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const weekdayLabel = useWeekdayLabel();
  const weeklyName = useWeeklyName();
  const { actions } = useTodayScreen();

  if (isFullReview(challenge)) {
    return <FullReviewRow date={date} />;
  }

  const name = weeklyName(challenge);

  const facts = [
    weekdayLabel(date),
    challenge.questions !== null &&
      challenge.questions > 0 &&
      t("{count, plural, one {# question} other {# questions}}", { count: challenge.questions }),
    challenge.timeLimitMinutes !== null && formatDuration(challenge.timeLimitMinutes),
  ].filter(Boolean);

  const content = (
    <>
      <ListRowLeading>
        <WeeklyMark challenge={challenge} />
      </ListRowLeading>
      <ChallengeLine facts={facts.join(FACT_SEPARATOR)} name={name} />
    </>
  );

  if (challenge.planItemId === null) {
    return <ListRow>{content}</ListRow>;
  }

  return <ListRowLink href={actions.challengeHref(challenge.planItemId)}>{content}</ListRowLink>;
}
