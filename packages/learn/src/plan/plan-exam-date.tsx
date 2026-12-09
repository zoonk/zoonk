"use client";

import { getTargetDateBounds } from "@zoonk/core/plans/target-date-range";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { ignoreHeldEnter } from "@zoonk/ui/hooks/use-keyboard";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createContext, use, useId, useState } from "react";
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
import { RequestScope } from "./layout-shared";
import { UseDateButton, useNoticeDayText } from "./notice-day";
import { usePlanScreen, usePlanToday } from "./plan-context";
import { usePlanChange } from "./use-plan-change";

type ExamDate = NonNullable<ReturnType<typeof usePlanScreen>["plan"]["examDate"]>;

/**
 * A field and its Save. A month the learner named stays a month until they pick its day, so the
 * field starts empty instead of showing a day they never chose.
 */
function ExamDateForm({ examDate, onSaved }: { examDate: ExamDate; onSaved: () => void }) {
  const t = useExtracted();
  const inputId = useId();
  const noteId = useId();
  const today = usePlanToday();
  const formatDate = useFormatIsoDate();
  const noticeDayText = useNoticeDayText();
  const { change, isPending } = usePlanChange();
  const { date, noticeDay } = examDate;
  const namedMonth = examDate.namedMonth && date !== null;
  const [value, setValue] = useState(namedMonth ? "" : (date ?? ""));
  const bounds = getTargetDateBounds(today);
  // A month's first day is a day of its own once the learner picks it.
  const canSave = value !== "" && (namedMonth || value !== date) && value >= bounds.min;

  const save = (targetDate: string) =>
    void change([{ kind: "setTargetDate", targetDate }], (outcome) => {
      if (outcome) {
        onSaved();
      }
    });

  return (
    <div className="flex flex-col gap-3">
      <label className="sr-only" htmlFor={inputId}>
        {t("Exam date")}
      </label>

      {namedMonth && (
        <p className="text-muted-foreground text-sm" id={noteId}>
          {t("{month} for now. Pick the day when you know it.", {
            month: formatDate(date, "sentenceMonth", { year: "always" }),
          })}
        </p>
      )}

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();

          if (canSave && !isPending) {
            save(value);
          }
        }}
      >
        <Input
          aria-describedby={namedMonth ? noteId : undefined}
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
          <UseDateButton disabled={isPending} onUse={() => save(noticeDay.date)} />
        </div>
      )}
    </div>
  );
}

const ExamDateContext = createContext<(() => void) | null>(null);

/** Held by the plan screen: the Plan's top and Adjust plan open the same sheet. */
export function ExamDateHost({ children }: { children: React.ReactNode }) {
  const t = useExtracted();
  const { plan } = usePlanScreen();
  const [open, setOpen] = useState(false);

  if (!plan.examDate) {
    return children;
  }

  return (
    <ExamDateContext value={() => setOpen(true)}>
      {children}

      <Drawer onOpenChange={setOpen} open={open}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{t("Exam date")}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-2">
            <RequestScope name="examDate">
              {open && <ExamDateForm examDate={plan.examDate} onSaved={() => setOpen(false)} />}
            </RequestScope>
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </ExamDateContext>
  );
}

/** Null for a goal that isn't an exam, which has no date to set. */
export function useOpenExamDate(): (() => void) | null {
  return use(ExamDateContext);
}

function ExamDateValue({ examDate }: { examDate: ExamDate }) {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const { date, estimated, namedMonth } = examDate;

  if (!date) {
    return t("Not set");
  }

  const written = formatDate(date, namedMonth ? "rowMonth" : "row", { year: "always" });
  return estimated ? t("~{date}", { date: written }) : written;
}

export function ExamDateRow() {
  const t = useExtracted();
  const { plan } = usePlanScreen();
  const openDate = useOpenExamDate();

  if (!plan.examDate || !openDate) {
    return null;
  }

  return (
    <ListRowButton aria-haspopup="dialog" onClick={openDate}>
      <ListRowLeading>
        <ListRowIcon>
          <FlagIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{t("Exam date")}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>
          <ExamDateValue examDate={plan.examDate} />
        </ListRowTrailing>
      </ListRowBody>
    </ListRowButton>
  );
}
