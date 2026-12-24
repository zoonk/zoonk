"use client";

import { Choices } from "@/components/app/choices";
import { FormSheet } from "@/components/app/form-sheet";
import { announceAbsenceAction } from "@/lib/family-actions";
import { useChange } from "@/lib/use-change";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { CalendarOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

const MOST_DAYS = 13;
const MAX_WORDS = 1000;

/** "She won't come tomorrow", said before anybody has to ask. */
export function TellAbsence({
  name,
  personId,
  today,
}: {
  name: string;
  personId: string;
  today: string;
}) {
  const t = useExtracted();
  const [from, to, words] = [useId(), useId(), useId()];
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState<"other" | "sick">("sick");
  const [startsOn, setStartsOn] = useState(today);
  const [endsOn, setEndsOn] = useState(today);
  const [said, setSaid] = useState("");

  const { change, pending } = useChange({
    alreadyAsked: t("The school asked you about this day. Answer their message."),
    noClasses: t("There’s no school on those days."),
  });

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
          description: "[button] A family says ahead that their child will be away from school.",
          message: "Won’t be at school",
        })}
      </Button>
      {isOpen && (
        <FormSheet
          action={t("Tell the school")}
          busy={pending}
          onClose={() => setIsOpen(false)}
          onSubmit={() =>
            change(
              () => announceAbsenceAction({ endsOn, personId, reason, startsOn, words: said }),
              {
                onDone: () => {
                  setIsOpen(false);
                  showSuccessToast(t("The school knows"));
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
                {t({ description: "The day a child's absence starts.", message: "Starts" })}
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
          </div>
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
