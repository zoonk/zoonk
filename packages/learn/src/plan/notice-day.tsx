"use client";

import { type NoSitting, type NoticeDay } from "@zoonk/core/plans/plan-view-contract";
import { Button } from "@zoonk/ui/components/button";
import { LEFT, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { safeAsync } from "@zoonk/utils/error";
import { CalendarCheckIcon, CalendarDaysIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Fragment, useTransition } from "react";
import {
  NoticeCard,
  NoticeCardActions,
  NoticeCardContent,
  NoticeCardLeading,
  NoticeCardTitle,
} from "../_components/notice-card";
import { useChangeSaveFailed } from "../_components/save-error";
import { useFormatIsoDate } from "../_utils/iso-date";

export function useNoticeDayText() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return ({ date, estimated }: NoticeDay): string =>
    estimated
      ? t("The exam's likely date is {date}.", { date: formatDate(date, "sentence") })
      : t("The official exam date is {date}. Use it?", { date: formatDate(date, "sentence") });
}

export function NoSittingWords({
  disabled,
  noSitting,
  onUse,
}: {
  disabled: boolean;
  noSitting: NoSitting;
  onUse: (date: string) => void;
}) {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return (
    <>
      <span>
        {t("No exam date in {month}", {
          month: formatDate(noSitting.month, "sentenceMonth", { year: "always" }),
        })}
      </span>
      {noSitting.closest.map((date) => (
        <Fragment key={date}>
          <span aria-hidden="true">{" · "}</span>
          <Button
            disabled={disabled}
            focusableWhenDisabled
            onClick={() => onUse(date)}
            type="button"
            variant="link"
          >
            {t({
              description: "[date-button] Button that chooses the suggested exam date.",
              message: "Use {date}",
              values: { date: formatDate(date, "sentence") },
            })}
          </Button>
        </Fragment>
      ))}
    </>
  );
}

export function UseDateButton({
  busy = false,
  disabled = false,
  onUse,
  size = "sm",
}: {
  busy?: boolean;
  disabled?: boolean;
  onUse: () => void;
  size?: "sm" | "lg";
}) {
  const t = useExtracted();

  return (
    <Button
      busy={busy}
      disabled={disabled}
      focusableWhenDisabled
      icon={<CalendarCheckIcon aria-hidden="true" />}
      size={size}
      onClick={onUse}
      variant="outline"
    >
      {t("Use this date")}
    </Button>
  );
}

function CalendarTile() {
  return (
    <NoticeCardLeading>
      <span className="bg-muted flex size-8 items-center justify-center rounded-lg">
        <CalendarDaysIcon className="size-4" />
      </span>
    </NoticeCardLeading>
  );
}

function NoticeDayCard({ day, onUse }: { day: NoticeDay; onUse: () => Promise<boolean> }) {
  const text = useNoticeDayText();
  const saveFailed = useChangeSaveFailed();
  const [isPending, startTransition] = useTransition();

  const use = () =>
    startTransition(async () => {
      const { data: saved } = await safeAsync(() => untilNavigation(onUse()));

      if (saved === LEFT) {
        return;
      }

      if (!saved) {
        saveFailed();
      }
    });

  return (
    <NoticeCard data-slot="notice-day">
      <CalendarTile />

      <NoticeCardContent>
        <NoticeCardTitle>{text(day)}</NoticeCardTitle>
        <NoticeCardActions>
          <UseDateButton busy={isPending} onUse={use} />
        </NoticeCardActions>
      </NoticeCardContent>
    </NoticeCard>
  );
}

function NoSittingCard({
  noSitting,
  onUse,
}: {
  noSitting: NoSitting;
  /** False when it couldn't be saved. */
  onUse: (date: string) => Promise<boolean>;
}) {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const saveFailed = useChangeSaveFailed();
  const [isPending, startTransition] = useTransition();

  const use = (date: string) =>
    startTransition(async () => {
      const { data: saved } = await safeAsync(() => untilNavigation(onUse(date)));

      if (saved === LEFT) {
        return;
      }

      if (!saved) {
        saveFailed();
      }
    });

  return (
    <NoticeCard data-slot="no-sitting">
      <CalendarTile />

      <NoticeCardContent>
        <NoticeCardTitle>
          {t("No exam date in {month}", {
            month: formatDate(noSitting.month, "sentenceMonth", { year: "always" }),
          })}
        </NoticeCardTitle>
        <NoticeCardActions>
          {noSitting.closest.map((date) => (
            <Button
              disabled={isPending}
              focusableWhenDisabled
              onClick={() => use(date)}
              key={date}
              size="sm"
              variant="outline"
            >
              {t({
                description: "[date-button] Button that chooses the suggested exam date.",
                message: "Use {date}",
                values: { date: formatDate(date, "sentence") },
              })}
            </Button>
          ))}
        </NoticeCardActions>
      </NoticeCardContent>
    </NoticeCard>
  );
}

export function NoticeDatesCard({
  noSitting,
  noticeDay,
  onUse,
}: {
  noSitting: NoSitting | null;
  noticeDay: NoticeDay | null;
  /** False when it couldn't be saved. */
  onUse: (date: string) => Promise<boolean>;
}) {
  if (noticeDay) {
    return <NoticeDayCard day={noticeDay} onUse={() => onUse(noticeDay.date)} />;
  }

  return noSitting ? <NoSittingCard noSitting={noSitting} onUse={onUse} /> : null;
}
