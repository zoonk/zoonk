"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { holdRecordsAction } from "@/lib/data-actions";
import { useChange } from "@/lib/use-change";
import { useExtracted } from "next-intl";
import { useState } from "react";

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
      onSubmit={save}
      open={open}
      title={t("Don’t delete yet")}
    >
      <TextField
        label={t("Who asked?")}
        onChange={(typed) => setHold({ ...hold, askedBy: typed })}
        placeholder={t({
          description: "Who may ask a school to keep records.",
          message: "A court, a lawyer",
        })}
        required
        value={askedBy}
      />
      <TextField
        label={t("Why?")}
        onChange={(typed) => setHold({ ...hold, why: typed })}
        required
        value={why}
      />
      <TextField
        label={t("Until when?")}
        onChange={(typed) => setHold({ ...hold, until: typed })}
        required
        type="date"
        value={until}
      />
    </FormSheet>
  );
}
