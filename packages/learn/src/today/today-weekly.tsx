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

/** The week's Trickster, conversation or mock exam. */
export type Weekly = NonNullable<TodayView["weeklyActivities"]>[number];

export function isSameDay(a: Date, b: Date | null): boolean {
  return b !== null && a.getTime() === b.getTime();
}

/** The week's items still ahead, from today on, each with its day. */
export function useWeeklyAhead(): (Weekly & { date: Date })[] {
  const { today } = useTodayScreen();

  return (today.weeklyActivities ?? []).filter(
    (weekly): weekly is Weekly & { date: Date } =>
      weekly.date !== null && weekly.date >= today.session.localDate,
  );
}

/** A mock the learner's plan doesn't include leaves its day to a full review of every topic. */
function isFullReview(weekly: Pick<Weekly, "access" | "activity">): boolean {
  return weekly.activity === "mockExam" && weekly.access === "plusRequired";
}

type WeeklyKind = "challenge" | "conversation" | "mock";

/** The kind's mark each activity wears. */
export function getWeeklyKind({ activity }: Pick<Weekly, "activity">): WeeklyKind {
  switch (activity) {
    case "mockExam":
      return "mock";
    case "conversation":
      return "conversation";
    case "trickster":
      return "challenge";
    default:
      return activity satisfies never;
  }
}

export function getWeeklyDayKind(
  weekly: Pick<Weekly, "access" | "activity">,
): WeeklyKind | "review" {
  return isFullReview(weekly) ? "review" : getWeeklyKind(weekly);
}

/** The week's item, named by what the learner does. */
export function useWeeklyName() {
  const t = useExtracted();

  return ({ activity }: Pick<Weekly, "activity">): string => {
    switch (activity) {
      case "mockExam":
        return t("Mock exam");
      case "conversation":
        return t("Conversation");
      case "trickster":
        return t("The Trickster");
      default:
        return activity satisfies never;
    }
  };
}

export function useWeeklyDayName() {
  const t = useExtracted();

  return (weekly: Pick<Weekly, "access" | "activity">): string => {
    if (isFullReview(weekly)) {
      return t("review");
    }

    switch (weekly.activity) {
      case "mockExam":
        return t("mock exam");
      case "conversation":
        return t({
          description:
            "The weekly speaking practice call, not a written chat with the buddy, mid-sentence, as in “conversation on Saturday”.",
          message: "conversation",
        });
      case "trickster":
        return t("the Trickster");
      default:
        return weekly.activity satisfies never;
    }
  };
}

export function useWeekdayLabel() {
  const formatWeekday = useFormatWeekday();
  return (date: Date) => toLabelCase(formatWeekday(date));
}

/** The Trickster wears his own face; a mock or a conversation its kind's mark. */
function WeeklyMark({ weekly }: { weekly: Pick<Weekly, "activity"> }) {
  const kind = getWeeklyKind(weekly);

  return kind === "challenge" ? (
    <Trickster className="size-4" view="face" />
  ) : (
    <KindMark kind={kind} />
  );
}

function WeeklyLine({ facts, name }: { facts: string; name: string }) {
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
      <WeeklyLine
        facts={[weekdayLabel(date), t("every topic")].join(FACT_SEPARATOR)}
        name={t({ description: "[noun] Names a review activity.", message: "Review" })}
      />
    </ListRow>
  );
}

/** A conversation is a lesson like any other: its day and nothing to pass. */
export function WeeklyRow({ date, weekly }: { date: Date; weekly: Weekly }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const weekdayLabel = useWeekdayLabel();
  const weeklyName = useWeeklyName();
  const { actions } = useTodayScreen();

  if (isFullReview(weekly)) {
    return <FullReviewRow date={date} />;
  }

  const name = weeklyName(weekly);

  const facts = [
    weekdayLabel(date),
    weekly.questions !== null &&
      weekly.questions > 0 &&
      t({
        description:
          "[assessment-count] Number of questions in an assessment or practice activity, including questions answered.",
        message: "{count, plural, one {# question} other {# questions}}",
        values: { count: weekly.questions },
      }),
    weekly.timeLimitMinutes !== null && formatDuration(weekly.timeLimitMinutes),
  ].filter(Boolean);

  const content = (
    <>
      <ListRowLeading>
        <WeeklyMark weekly={weekly} />
      </ListRowLeading>
      <WeeklyLine facts={facts.join(FACT_SEPARATOR)} name={name} />
    </>
  );

  if (weekly.planItemId === null) {
    return <ListRow>{content}</ListRow>;
  }

  return <ListRowLink href={actions.challengeHref(weekly.planItemId)}>{content}</ListRowLink>;
}
