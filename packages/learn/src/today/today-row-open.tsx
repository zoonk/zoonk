"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { useState, useTransition } from "react";
import { StepOpenFailed } from "../_components/step-open-failed";
import { LearnLink } from "../learn-link";
import { type DayStep } from "../session/session-types";
import { useTodayScreen } from "./today-context";

/**
 * Its `::after` stretches over the whole row, so the row is one target with its focus ring there.
 */
export const ROW_OPEN_CLASS =
  "flex min-w-0 text-left outline-none after:absolute after:top-1/2 after:h-full after:min-h-11 after:-translate-y-1/2 after:rounded-lg focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50 aria-disabled:cursor-default";

export function RowOpen({
  block,
  children,
  describedBy,
  isNext,
  label,
}: {
  block: DayStep;
  children: React.ReactNode;
  /** The id of what the row's name leaves out, such as why a lesson is back. */
  describedBy?: string;
  isNext: boolean;
  label: string;
}) {
  const { actions } = useTodayScreen();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const open = () => {
    setFailed(false);

    startTransition(async () => {
      const { data: opened } = await safeAsync(() => actions.openBlock(block));
      setFailed(!opened);
    });
  };

  const href = actions.lessonHref(block);

  if (href) {
    return (
      <LearnLink
        aria-describedby={describedBy}
        aria-label={label}
        className={cn(ROW_OPEN_CLASS, isNext ? "after:inset-x-0" : "after:-inset-x-bleed")}
        data-slot="today-row-open"
        href={href}
        lessonWritten
        prefetch={isNext}
      >
        {children}
      </LearnLink>
    );
  }

  return (
    <>
      <button
        aria-busy={pending || undefined}
        aria-describedby={describedBy}
        aria-disabled={pending || undefined}
        aria-label={label}
        className={cn(ROW_OPEN_CLASS, isNext ? "after:inset-x-0" : "after:-inset-x-bleed")}
        data-slot="today-row-open"
        onClick={pending ? undefined : open}
        type="button"
      >
        {children}
      </button>

      {failed && <StepOpenFailed />}
    </>
  );
}

export function LessonAgainLink({
  children,
  describedBy,
  label,
  lessonId,
}: {
  children: React.ReactNode;
  describedBy?: string;
  label: string;
  lessonId: string;
}) {
  const { actions } = useTodayScreen();

  return (
    <LearnLink
      aria-describedby={describedBy}
      aria-label={label}
      className={cn(ROW_OPEN_CLASS, "after:-inset-x-bleed")}
      href={actions.lessonAgainHref(lessonId)}
      lessonWritten
      prefetch={false}
    >
      {children}
    </LearnLink>
  );
}
