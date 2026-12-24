"use client";

import { FormSheet } from "@/components/people/form-sheet";
import { holdRecordsAction } from "@/lib/data-actions";
import { useChange } from "@/lib/use-change";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

const EMPTY = { askedBy: "", until: "", why: "" };

/** Who asked, why and until when: what someone needs to know years later. */
export function HoldSheet({
  onClose,
  open,
  personId,
  schoolId,
}: {
  onClose: () => void;
  open: boolean;
  /** Null for the whole school. */
  personId: string | null;
  schoolId: string;
}) {
  const t = useExtracted();
  const id = useId();

  const { change, pending } = useChange({
    beingDeleted: t("Records are being deleted right now. Try again in a few minutes."),
    past: t("Pick a day that hasn’t passed."),
  });

  const [hold, setHold] = useState(EMPTY);
  const { askedBy, until, why } = hold;

  const save = () =>
    change(() => holdRecordsAction({ ...hold, personId, schoolId }), {
      onDone: () => {
        setHold(EMPTY);
        onClose();
      },
    });

  return (
    <FormSheet
      busy={pending}
      canSave={Boolean(askedBy.trim() && until && why.trim())}
      onClose={onClose}
      onSave={save}
      open={open}
      title={t("Don’t delete yet")}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-by`}>{t("Who asked?")}</FieldLabel>
        <Input
          id={`${id}-by`}
          onChange={(event) => setHold({ ...hold, askedBy: event.target.value })}
          placeholder={t({
            description: "Who may ask a school to keep records.",
            message: "A court, a lawyer",
          })}
          required
          value={askedBy}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-why`}>{t("Why?")}</FieldLabel>
        <Input
          id={`${id}-why`}
          onChange={(event) => setHold({ ...hold, why: event.target.value })}
          required
          value={why}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-until`}>{t("Until when?")}</FieldLabel>
        <Input
          id={`${id}-until`}
          onChange={(event) => setHold({ ...hold, until: event.target.value })}
          required
          type="date"
          value={until}
        />
      </Field>
    </FormSheet>
  );
}
