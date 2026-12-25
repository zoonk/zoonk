"use client";

import { Choices } from "@/components/app/choices";
import { FormSheet } from "@/components/app/form-sheet";
import { announceAbsenceAction } from "@/lib/family-actions";
import { getRollPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { CalendarOffIcon, TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

const MOST_DAYS = 13;
const MAX_WORDS = 1000;

/** The attendance that has the child here today. */
type HereToday = { classId: string; className: string; slot: number };

/** The class says one thing and the phone another, so whoever writes it down sees to the attendance first. */
function MarkedHere({ here, name, today }: { here: HereToday; name: string; today: string }) {
  const t = useExtracted();
  const { classId, className, slot } = here;

  return (
    <div className="flex flex-col items-start gap-3">
      <p className="flex gap-2.5">
        <TriangleAlertIcon aria-hidden="true" className="text-warning-text size-5 shrink-0" />
        {t({
          description:
            "A family phoned to say their child won't be at school, and a class has the child in the room.",
          message: "{class} marked {name} here today.",
          values: { class: className, name },
        })}
      </p>
      <LearnLink
        className={buttonVariants({ variant: "outline" })}
        href={getRollPath({ classId, day: today, slot })}
      >
        {t("Attendance")}
      </LearnLink>
    </div>
  );
}

/** "She won't come tomorrow", said before anybody has to ask: by a family, or by whoever answered its call. */
export function TellAbsence({
  here = null,
  isStaff = false,
  name,
  personId,
  startsOpen = false,
  today,
}: {
  here?: HereToday | null;
  isStaff?: boolean;
  name: string;
  personId: string;
  /** The search box said already what it's for. */
  startsOpen?: boolean;
  today: string;
}) {
  const t = useExtracted();
  const [from, to, words] = [useId(), useId(), useId()];
  const [isOpen, setIsOpen] = useState(startsOpen);
  const [reason, setReason] = useState<"later" | "other" | "sick">("sick");
  const [startsOn, setStartsOn] = useState(today);
  const [endsOn, setEndsOn] = useState(today);
  const [said, setSaid] = useState("");

  const router = useRouter();

  const { change, pending } = useChange(
    {
      alreadyAsked: isStaff
        ? t("This day is still open under Not here. Settle it there.")
        : t("The school asked you about this day. Answer their message."),
      alreadyKnown: t("The school already knows about that day."),
      isHere: t("A class marked them here today."),
      noClasses: t("There’s no school on those days."),
    },
    // Attendance was taken since this page was read, which then names the class.
    { onRefused: { isHere: () => router.refresh() } },
  );

  const isLater = reason === "later";
  const hereToday = startsOn === today ? here : null;
  const last = addIsoDays({ day: startsOn, days: MOST_DAYS });

  return (
    <>
      <Button
        icon={<CalendarOffIcon aria-hidden="true" />}
        onClick={() => setIsOpen(true)}
        size="lg"
        variant="outline"
      >
        {t({
          description: "[button] Says ahead that a child won't come to school, or comes later.",
          message: "Away or late",
        })}
      </Button>
      {isOpen && (
        <FormSheet
          action={isStaff ? undefined : t("Tell the school")}
          busy={pending}
          canSave={!hereToday}
          onClose={() => setIsOpen(false)}
          onSubmit={() =>
            change(
              () =>
                announceAbsenceAction({
                  endsOn: isLater ? startsOn : endsOn,
                  personId,
                  reason,
                  startsOn,
                  words: said,
                }),
              {
                onDone: ({ next }) => {
                  setIsOpen(false);
                  setSaid("");

                  if (!isStaff) {
                    showSuccessToast(next === "sent" ? t("Sent") : t("The school knows"));
                  }
                },
              },
            )
          }
          title={name}
        >
          <Choices label={t("Why")}>
            <Toggle
              onPressedChange={() => setReason("sick")}
              pressed={reason === "sick"}
              size="lg"
              variant="outline"
            >
              {t({ description: "Why a child won't be at school.", message: "Sick" })}
            </Toggle>
            <Toggle
              onPressedChange={() => setReason("later")}
              pressed={isLater}
              size="lg"
              variant="outline"
            >
              {t({
                description: "A family said their child comes later.",
                message: "Coming later",
              })}
            </Toggle>
            <Toggle
              onPressedChange={() => setReason("other")}
              pressed={reason === "other"}
              size="lg"
              variant="outline"
            >
              {t({ description: "Why a child won't be at school.", message: "Something else" })}
            </Toggle>
          </Choices>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor={from}>
                {isLater
                  ? t({ description: "The day a child comes in late to school.", message: "Day" })
                  : t({ description: "The day a child's absence starts.", message: "Starts" })}
              </FieldLabel>
              <Input
                id={from}
                min={today}
                onChange={(event) => {
                  const next = event.target.value;
                  setStartsOn(next);
                  setEndsOn(endsOn < next ? next : endsOn);
                }}
                required
                type="date"
                value={startsOn}
              />
            </Field>
            {!isLater && (
              <Field>
                <FieldLabel htmlFor={to}>
                  {t({ description: "The day a child's absence ends.", message: "Ends" })}
                </FieldLabel>
                <Input
                  id={to}
                  max={startsOn && last}
                  min={startsOn}
                  onChange={(event) => setEndsOn(event.target.value)}
                  required
                  type="date"
                  value={endsOn}
                />
              </Field>
            )}
          </div>
          {hereToday && <MarkedHere here={hereToday} name={name} today={today} />}
          <Field>
            <FieldLabel htmlFor={words}>{t("Say more")}</FieldLabel>
            <Input
              id={words}
              maxLength={MAX_WORDS}
              onChange={(event) => setSaid(event.target.value)}
              value={said}
            />
          </Field>
        </FormSheet>
      )}
    </>
  );
}
