"use client";

import { getTargetDateBounds } from "@zoonk/core/plans/target-date-range";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { ignoreHeldEnter } from "@zoonk/ui/hooks/use-keyboard";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import {
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";
import { useFormatIsoDate } from "../_utils/iso-date";
import { useSharedState } from "./layout-shared";
import { UseDateButton, useNoticeDayText } from "./notice-day";
import { usePlanScreen } from "./plan-context";
import { usePlanChange } from "./use-plan-change";

function useDateNote() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return function dateNote({
    namedMonth,
    targetDate,
  }: {
    namedMonth: boolean;
    targetDate: string | null;
  }): string | null {
    return namedMonth && targetDate
      ? t("{month} for now. Pick the day when you know it.", {
          month: formatDate(targetDate, "sentenceMonth", { year: "always" }),
        })
      : null;
  };
}

function useFieldDate({
  namedMonth,
  targetDate,
}: {
  namedMonth: boolean;
  targetDate: string | null;
}): [string, (value: string) => void] {
  const fromPlan = namedMonth ? "" : (targetDate ?? "");
  const [value, setValue] = useState(fromPlan);
  const [shownDate, setShownDate] = useState(targetDate);

  if (shownDate !== targetDate) {
    setShownDate(targetDate);
    setValue(fromPlan);
  }

  return [value, setValue];
}

/**
 * The day itself: a field and its Save. A month the learner named stays a month until they pick its
 * day, so the field starts empty instead of showing a day they never chose.
 */
function DateForm({ onSaved }: { onSaved: () => void }) {
  const t = useExtracted();
  const inputId = useId();
  const noteId = useId();
  const { goal, plan, today } = usePlanScreen();
  const { change, isPending } = usePlanChange();
  const noticeDayText = useNoticeDayText();
  const { noticeDay, targetDate, targetDateNamedMonth } = plan.schedule;
  const namedMonth = targetDateNamedMonth && targetDate !== null;
  const noteFor = useDateNote();
  const [value, setValue] = useFieldDate({ namedMonth, targetDate });

  const setDate = async (date: string) => {
    const outcome = await change([{ kind: "setTargetDate", targetDate: date }]);

    if (outcome?.status === "applied") {
      setValue(date);
      onSaved();
    }
  };

  const note = noteFor({ namedMonth, targetDate });
  const bounds = getTargetDateBounds(today);
  // A month's first day is a day of its own once the learner picks it.
  const canSave = value !== "" && (namedMonth || value !== targetDate) && value >= bounds.min;

  return (
    <div className="flex flex-col gap-3">
      <label className="sr-only" htmlFor={inputId}>
        {goal.kind === "exam" ? t("Exam date") : t("End date")}
      </label>

      {note && (
        <p className="text-muted-foreground text-sm" id={noteId}>
          {note}
        </p>
      )}

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();

          if (canSave && !isPending) {
            void setDate(value);
          }
        }}
      >
        <Input
          aria-describedby={note ? noteId : undefined}
          className="min-w-0 flex-1"
          id={inputId}
          max={bounds.max}
          min={bounds.min}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={ignoreHeldEnter}
          readOnly={isPending}
          type="date"
          value={value}
        />
        {/* There before a date is typed, so the row keeps one end edge and the field never narrows. */}
        <Button
          busy={isPending}
          disabled={!canSave && !isPending}
          focusableWhenDisabled
          size="lg"
          type="submit"
        >
          {t("Save")}
        </Button>
      </form>

      {noticeDay && (
        <div className="flex flex-col items-start gap-2 text-sm">
          <p className="text-muted-foreground">{noticeDayText(noticeDay)}</p>
          <UseDateButton disabled={isPending} onUse={() => void setDate(noticeDay.date)} />
        </div>
      )}
    </div>
  );
}

/**
 * The row's value: the day the learner or the exam set, "~" when it's the exam's likely day. An
 * exam without one never shows the month its plan finishes, which isn't the exam's date.
 */
function FinishValue() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const { goal, paused, plan, today } = usePlanScreen();
  const { targetDate, targetDateEstimated, targetDateNamedMonth } = plan.schedule;
  const { endDate } = plan.estimate;

  if (targetDate && targetDateNamedMonth) {
    return formatDate(targetDate, "rowMonth", { year: "always" });
  }

  if (targetDate) {
    const date = formatDate(targetDate, "row", { year: "always" });
    return targetDateEstimated ? t("~{date}", { date }) : date;
  }

  if (goal.kind === "exam") {
    return t("To be confirmed");
  }

  if (paused || plan.end || !endDate || endDate < today) {
    return null;
  }

  return formatDate(endDate, "rowMonth", { year: "always" });
}

/**
 * When the plan ends, as a row that moves with the time and the days; it opens the date to set it
 * instead. The date's sheet stays open when a resize swaps the editor's frame, so a save keeps
 * showing.
 */
export function PlanDate() {
  const t = useExtracted();
  const [open, setOpen] = useSharedState("dateOpen", false);
  const { goal } = usePlanScreen();

  if (goal.kind === "explain") {
    return null;
  }

  const title =
    goal.kind === "exam"
      ? t("Exam date")
      : t({
          description:
            "[end-date-label] A row's label beside the date the plan ends, like “Finish  Jul 2027”: a noun for the end date, never a button that finishes something (German “Ende”, Portuguese “Término”).",
          id: "planFinishRow",
          message: "Finish",
        });

  return (
    <>
      <ListRowButton aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <ListRowLeading>
          <ListRowIcon>
            <FlagIcon />
          </ListRowIcon>
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="text-foreground">
            <FinishValue />
          </ListRowTrailing>
        </ListRowBody>
      </ListRowButton>

      <Drawer onOpenChange={setOpen} open={open}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>
              {goal.kind === "exam"
                ? t("Exam date")
                : t({
                    description:
                      "The title of the sheet where the learner picks the date their plan should end by: name that date, never a button (German “Enddatum”, Portuguese “Data de término”).",
                    message: "Finish by",
                  })}
            </DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-2">
            <DateForm onSaved={() => setOpen(false)} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
