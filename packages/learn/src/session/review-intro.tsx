"use client";

import { CalendarClockIcon, HourglassIcon, RotateCcwIcon, TimerIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useSyncExternalStore } from "react";
import { Disclosure } from "../_components/disclosure";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { deviceStorage, subscribeToDeviceStorage } from "../_utils/device-storage";

function getStartsKey(goalId: string): string {
  return `zoonk:review-intro-starts:${goalId}`;
}

/** A review says what it is the first few times a learner starts one, then names its topics. */
const INTRO_FOR_STARTS = 3;

/** Counted per goal, so a learner sharing the device still gets the line. */
function readStarts(goalId: string): number {
  return Number(deviceStorage.get(getStartsKey(goalId))) || 0;
}

export function noteReviewStart(goalId: string): void {
  deviceStorage.set(getStartsKey(goalId), String(readStarts(goalId) + 1));
}

function useIsNewToReviews(goalId: string): boolean {
  return useSyncExternalStore(
    subscribeToDeviceStorage,
    () => readStarts(goalId) < INTRO_FOR_STARTS,
    () => true,
  );
}

/** What a review is, for a learner who has started only a few; null once they know. */
export function useNewToReviewsLine(goalId: string): string | null {
  const t = useExtracted();

  return useIsNewToReviews(goalId)
    ? t("Questions on what you studied before, so it stays with you.")
    : null;
}

function IntroRow({
  description,
  icon,
  title,
}: {
  description: string;
  icon: React.ReactNode;
  title: string;
}) {
  return (
    <ListRow>
      <ListRowLeading>
        <ListRowIcon>{icon}</ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription>{description}</ListRowDescription>
      </ListRowContent>
    </ListRow>
  );
}

/** How a review picks its questions, behind one row, for the learner who asks. */
export function ReviewIntro() {
  const t = useExtracted();

  return (
    <ListGroup>
      <Disclosure
        icon={
          <ListRowIcon>
            <RotateCcwIcon />
          </ListRowIcon>
        }
        title={t("How reviews work")}
      >
        <ListGroup>
          <IntroRow
            description={t("Each idea you study comes back right before you'd start to forget it.")}
            icon={<HourglassIcon />}
            title={t("Just before you forget")}
          />
          <IntroRow
            description={t(
              "Get it right and it returns in days, then weeks, then months. Miss it and it's back sooner.",
            )}
            icon={<CalendarClockIcon />}
            title={t("Right answers wait longer")}
          />
          <IntroRow
            description={t("Ten questions at most, even after days away.")}
            icon={<TimerIcon />}
            title={t("Always short")}
          />
        </ListGroup>
      </Disclosure>
    </ListGroup>
  );
}
