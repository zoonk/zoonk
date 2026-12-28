"use client";

import { useChange } from "@/lib/use-change";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { AlarmClockIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { TextField } from "../app/text-field";
import { comeBackToAction } from "./talk-actions";

const MAX_STEP = 120;

/** "Find Ava at lunch", on the day it's for: it waits on Today from then on, for whoever wrote it. */
function ComeBackSheet({
  onClose,
  student,
  today,
}: {
  onClose: () => void;
  student: { id: string; name: string };
  today: string;
}) {
  const t = useExtracted();
  const [nextStep, setNextStep] = useState("");
  const [day, setDay] = useState(addIsoDays({ day: today, days: 1 }));
  const { change, pending } = useChange({ pastDay: t("Pick today or a later day.") });

  return (
    <FormSheet
      busy={pending}
      canSave={nextStep.trim() !== "" && day !== ""}
      onClose={onClose}
      onSubmit={() =>
        change(() => comeBackToAction({ day, nextStep, personId: student.id }), {
          onDone: () => {
            onClose();
            showSuccessToast(t("Reminder saved"));
          },
        })
      }
      title={student.name}
    >
      <TextField
        autoFocus
        label={t({
          description: "What somebody at a school wants to do about a student on a day.",
          message: "What to do",
        })}
        maxLength={MAX_STEP}
        onChange={setNextStep}
        required
        value={nextStep}
      />
      <TextField
        label={t({ description: "The day a reminder is for.", message: "Day" })}
        min={today}
        onChange={setDay}
        required
        type="date"
        value={day}
      />
    </FormSheet>
  );
}

/** Leaves a day to come back to a student, from a conversation about them or from their page. */
export function ComeBackButton({
  isInBar = false,
  student,
  today,
}: {
  /** At the end of a page's top bar. */
  isInBar?: boolean;
  student: { id: string; name: string };
  today: string;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        aria-haspopup="dialog"
        icon={isInBar ? <AlarmClockIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}
        onClick={() => setIsOpen(true)}
        {...(isInBar
          ? { size: "bar", variant: "outline" }
          : { edge: "end", size: "sm", variant: "ghost" })}
      >
        {t({
          description: "[button] Writes something to do about a student on a later day.",
          message: "Reminder",
        })}
      </Button>
      {isOpen && <ComeBackSheet onClose={() => setIsOpen(false)} student={student} today={today} />}
    </>
  );
}
