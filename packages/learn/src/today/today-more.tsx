"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { MessageCircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { KindDot } from "../_components/kind-tile";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { useBuddyName } from "../buddies/use-buddy-name";
import { ExtraTimeButton } from "../session/extra-time-button";
import { useTodayScreen } from "./today-context";
import { EarlierLessons } from "./today-earlier-lessons";
import { getChallengeEventKind, useWeekdayLabel, useWeeklyName } from "./today-week-challenge";
import { useDayState, useHasNextBlock, useTodayPastDate, useUpNextLessons } from "./use-today-copy";

function MoreTime() {
  const t = useExtracted();
  const { actions, today } = useTodayScreen();
  const { extraTime } = today.session;

  if (!extraTime.available) {
    return null;
  }

  return (
    <ExtraTimeButton
      action={actions.addExtraTime}
      label={
        today.studiedToday
          ? undefined
          : t("Practice {minutes} min", { minutes: String(extraTime.minutes) })
      }
      maps={extraTime.maps}
      minutes={extraTime.minutes}
      size="page"
    />
  );
}

function ChallengeRow() {
  const t = useExtracted();
  const weekdayLabel = useWeekdayLabel();
  const weeklyName = useWeeklyName();
  const { actions, today } = useTodayScreen();
  const challenge = today.weeklyChallenge;

  if (!challenge?.date || !challenge.planItemId || challenge.date < today.session.localDate) {
    return null;
  }

  return (
    <ListRowLink href={actions.challengeHref(challenge.planItemId)}>
      <ListRowLeading>
        <KindDot kind={getChallengeEventKind(challenge)} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>
          {t({
            description:
              'A row on Today once the day is done, opening the week\'s item, like "The Trickster on Saturday" or "Mock exam on Saturday".',
            message: "{name} on {day}",
            values: { day: weekdayLabel(challenge.date), name: weeklyName(challenge) },
          })}
        </ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}

function BuddyPracticeRow() {
  const t = useExtracted();
  const { actions, buddy } = useTodayScreen();
  const name = useBuddyName(buddy);

  return (
    <ListRowLink href={actions.buddyHref}>
      <ListRowLeading>
        <ListRowIcon>
          <MessageCircleIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{t("Practice with {name}", { name })}</ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}

export function TodayMore({ className }: { className?: string }) {
  const state = useDayState();
  const pastDate = useTodayPastDate();
  const keepLearning = useUpNextLessons().length > 0;
  const hasNext = useHasNextBlock();

  if (pastDate || keepLearning) {
    return null;
  }

  if (state === "ahead") {
    return (
      <ListGroup className={cn("empty:hidden", className)} data-slot="today-more">
        <ChallengeRow />
        <BuddyPracticeRow />
      </ListGroup>
    );
  }

  return (
    <div className={cn("flex flex-col gap-3 empty:hidden", className)} data-slot="today-more">
      {state === "done" && !hasNext && <MoreTime />}
      {(state === "underway" || state === "done") && <EarlierLessons />}
    </div>
  );
}
