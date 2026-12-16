"use client";

import { getTargetDateBounds } from "@zoonk/core/plans/target-date-bounds";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { ignoreHeldEnter } from "@zoonk/ui/hooks/use-keyboard";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { EnterButton } from "../_components/enter-button";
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
import { usePlanScreen, usePlanToday } from "./plan-context";
import { usePlanChange } from "./use-plan-change";

type ExamDate = NonNullable<ReturnType<typeof usePlanScreen>["plan"]["examDate"]>;

/**
 * A field, with Save as the sheet's main action. A month the learner named stays a month until they
 * pick its day, so the field starts empty instead of showing a day they never chose.
 */
function ExamDateForm({ examDate, onSaved }: { examDate: ExamDate; onSaved: () => void }) {
  const t = useExtracted();
  const formId = useId();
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
    <>
      <DrawerContent className="flex flex-col gap-3 pt-2">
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
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();

            if (canSave && !isPending) {
              save(value);
            }
          }}
        >
          <Input
            aria-describedby={namedMonth ? noteId : undefined}
            className="w-full"
            id={inputId}
            max={bounds.max}
            min={bounds.min}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={ignoreHeldEnter}
            readOnly={isPending}
            type="date"
            value={value}
          />
        </form>

        {noticeDay && (
          <div className="flex flex-col items-start gap-2 text-sm">
            <p className="text-muted-foreground">{noticeDayText(noticeDay)}</p>
            <UseDateButton
              date={noticeDay.dayNumber ? noticeDay.date : undefined}
              disabled={isPending}
              onUse={() => save(noticeDay.date)}
              size="lg"
            />
          </div>
        )}
      </DrawerContent>

      <DrawerFooter>
        <EnterButton busy={isPending} disabled={!canSave} form={formId} size="lg" type="submit">
          {t("Save")}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}

/** The Plan's top and Adjust plan each open their own, so it always lands over what opened it. */
export function ExamDateSheet({
  onOpenChange,
  open,
}: {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const t = useExtracted();
  const { examDate } = usePlanScreen().plan;

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Exam date")}</DrawerTitle>
        </SheetHeader>
        {open && examDate && (
          <ExamDateForm examDate={examDate} onSaved={() => onOpenChange(false)} />
        )}
      </DrawerPopup>
    </Drawer>
  );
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

/** Its sheet stays open when a resize swaps the editor's frame, so a save keeps showing. */
export function ExamDateRow() {
  const t = useExtracted();
  const { plan } = usePlanScreen();
  const [open, setOpen] = useSharedState("open", false);

  if (!plan.examDate) {
    return null;
  }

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
            <ListRowTitle>{t("Exam date")}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="font-sans">
            <ExamDateValue examDate={plan.examDate} />
          </ListRowTrailing>
        </ListRowBody>
      </ListRowButton>

      <ExamDateSheet onOpenChange={setOpen} open={open} />
    </>
  );
}
