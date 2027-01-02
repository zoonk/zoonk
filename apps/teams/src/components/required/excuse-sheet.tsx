"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

const MAX_WHY = 200;

export function ExcuseSheet({
  busy,
  onClose,
  onSave,
  person,
  today,
}: {
  busy: boolean;
  onClose: () => void;
  onSave: (excuse: { until: string; why: string | null }) => void;
  person: { name: string };
  today: Date;
}) {
  const t = useExtracted();
  const id = useId();
  const [until, setUntil] = useState("");
  const [why, setWhy] = useState("");

  return (
    <FactSheet
      busy={busy}
      disabled={until === ""}
      done={t("Save")}
      onClose={onClose}
      onDone={() => onSave({ until, why: why.trim() || null })}
      title={t({
        description:
          "Title of a sheet that says somebody doesn't need one training until a day, such as since they took it elsewhere. {name} is that person.",
        message: "Excuse {name}",
        values: { name: person.name },
      })}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-until`}>
          {t({
            description: "Label over the day until which somebody is excused from a training.",
            message: "Until",
          })}
        </FieldLabel>
        <Input
          id={`${id}-until`}
          min={toIsoDay(today)}
          onChange={(event) => setUntil(event.target.value)}
          type="date"
          value={until}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-why`}>
          {t({
            description:
              "Label of a field: why somebody hasn't taken a training yet, for an inspector who asks. {name} is that person.",
            message: "Why, in a few words. {name} and an inspector can read it.",
            values: { name: person.name },
          })}
        </FieldLabel>
        <Input
          id={`${id}-why`}
          maxLength={MAX_WHY}
          onChange={(event) => setWhy(event.target.value)}
          value={why}
        />
      </Field>
    </FactSheet>
  );
}
