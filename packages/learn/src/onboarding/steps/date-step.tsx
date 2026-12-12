"use client";

import { type NoSitting } from "@zoonk/core/plans/plan-view-contract";
import { getTargetDateBounds } from "@zoonk/core/plans/target-date-bounds";
import { type OnboardingDateProblem } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { DateLeaf } from "@zoonk/ui/components/date-leaf";
import { Input, InputError } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { CalendarIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useFormatIsoDate, useTodayInZone } from "../../_utils/iso-date";
import { useAppLocale } from "../../_utils/locale";
import { NoSittingWords } from "../../plan/notice-day";
import { ChoiceList } from "../choice-list";
import { type OnboardingAnswer } from "../onboarding-actions";
import { StepForm } from "./step-form";

type StepProps = { onAnswer: (input: OnboardingAnswer) => void; pending: boolean; subject: string };

type FoundExamDays = { choices: string[]; days: string[]; estimated: boolean };

function SittingChoiceStep({
  choices,
  estimated,
  initialDate,
  onAnswer,
  onOtherDate,
  pending,
  subject,
}: StepProps & {
  choices: string[];
  estimated: boolean;
  initialDate: string | null;
  onOtherDate: () => void;
}) {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  const [picked, setPicked] = useState(
    initialDate && choices.includes(initialDate) ? initialDate : (choices[0] ?? null),
  );

  return (
    <StepForm
      canContinue={picked !== null}
      description={
        estimated
          ? t(
              "These are the expected dates until the notice confirms them. You take the exam on one of them.",
            )
          : t("This exam is held several times a year. You take it on one of these dates.")
      }
      onContinue={() => picked && onAnswer({ question: "targetDate", targetDate: picked })}
      onSkip={onOtherDate}
      pending={pending}
      skipIcon={<CalendarIcon aria-hidden="true" />}
      skipLabel={t("Another date")}
      subject={subject}
      title={t("Which date is yours?")}
    >
      <ChoiceList
        choices={choices.map((date) => ({
          label: formatDate(date, "row", { year: "always" }),
          value: date,
        }))}
        label={t("Exam date")}
        onChange={setPicked}
        readOnly={pending}
        value={picked}
      />
    </StepForm>
  );
}

function FoundDateStep({
  exam,
  onAnswer,
  onOtherDate,
  pending,
  subject,
  today,
}: StepProps & { exam: FoundExamDays; onOtherDate: () => void; today: string }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [first = ""] = exam.days;

  return (
    <StepForm
      description={
        exam.estimated ? t("This is the expected date until the notice confirms it.") : undefined
      }
      onContinue={() => onAnswer({ question: "targetDate", targetDate: first })}
      onSkip={onOtherDate}
      pending={pending}
      skipIcon={<CalendarIcon aria-hidden="true" />}
      skipLabel={t("Another date")}
      subject={subject}
      title={t(
        "{count, plural, one {Is this your exam date?} other {Are these your exam dates?}}",
        { count: exam.days.length },
      )}
    >
      <div className="flex flex-wrap gap-3">
        {exam.days.map((day) => (
          <DateLeaf isoDate={day} key={day} locale={locale} size="page" today={today} />
        ))}
      </div>
    </StepForm>
  );
}

/** An exam's day: the one its calendar gives, to confirm, or the learner's own. */
export function DateStep({
  booked,
  dateProblem,
  exam,
  initialDate,
  timeZone,
  ...props
}: StepProps & {
  /** An exam the learner books their own day for: not having booked it yet is the other answer. */
  booked: boolean;
  dateProblem: OnboardingDateProblem | null;
  exam: FoundExamDays | null;
  initialDate: string | null;
  timeZone: string | null;
}) {
  const today = useTodayInZone(timeZone);

  const [otherDate, setOtherDate] = useState(
    () =>
      !exam ||
      (initialDate !== null && initialDate !== exam.days[0] && !exam.choices.includes(initialDate)),
  );

  if (exam && !otherDate && exam.choices.length > 1) {
    return (
      <SittingChoiceStep
        {...props}
        choices={exam.choices}
        estimated={exam.estimated}
        initialDate={initialDate}
        onOtherDate={() => setOtherDate(true)}
      />
    );
  }

  if (exam && !otherDate) {
    return (
      <FoundDateStep {...props} exam={exam} onOtherDate={() => setOtherDate(true)} today={today} />
    );
  }

  return (
    <DateFieldStep
      {...props}
      booked={booked}
      initialDate={initialDate}
      noSitting={dateProblem?.kind === "noSitting" ? dateProblem : null}
      today={today}
    />
  );
}

const MONTH_LENGTH = "YYYY-MM".length;

function DateFieldStep({
  booked,
  initialDate,
  noSitting,
  onAnswer,
  pending,
  subject,
  today,
}: StepProps & {
  booked: boolean;
  initialDate: string | null;
  noSitting: NoSitting | null;
  today: string;
}) {
  const t = useExtracted();
  const inputId = useId();
  const noteId = useId();
  const [date, setDate] = useState(initialDate ?? "");

  // The browser explains a day past the latest on Continue. Today stays in range: a phone's picker
  // fills it in on a tap, and it means no date.
  const { max } = getTargetDateBounds(today);

  // Typing a year passes through 0002, 0020 and 0202, so the note waits for the whole year.
  const passed = date !== "" && date < today && !date.startsWith("0");

  const noSittingShown =
    noSitting && date.slice(0, MONTH_LENGTH) === noSitting.month.slice(0, MONTH_LENGTH)
      ? noSitting
      : null;

  return (
    <StepForm
      canContinue={!passed}
      onContinue={() =>
        onAnswer({ question: "targetDate", targetDate: date > today ? date : null })
      }
      onSkip={() => onAnswer({ question: "targetDate", targetDate: null })}
      pending={pending}
      skipLabel={booked ? t("Not booked yet") : t("I don't know yet")}
      subject={subject}
      title={t("When is your exam?")}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor={inputId}>{t("Date")}</Label>

        <Input
          aria-describedby={noteId}
          id={inputId}
          max={max}
          min={today}
          onChange={(event) => setDate(event.target.value)}
          type="date"
          value={date}
        />
        <InputError aria-live="polite" className="min-h-5" id={noteId}>
          {passed && t("Pick a date after today.")}
        </InputError>

        {noSittingShown && (
          <p className="text-muted-foreground text-sm" data-slot="no-sitting">
            <NoSittingWords
              disabled={pending}
              noSitting={noSittingShown}
              onUse={(targetDate) => onAnswer({ question: "targetDate", targetDate })}
            />
          </p>
        )}
      </div>
    </StepForm>
  );
}
