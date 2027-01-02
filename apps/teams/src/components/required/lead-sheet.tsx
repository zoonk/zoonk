"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { MAX_NAME, type PartSheetProps } from "./part-sheet-contract";

/** Who answers for the training, as Brazil's rules want on each certificate. */
export function LeadSheet({
  busy,
  description,
  label,
  later,
  onClose,
  onSave,
  part: { technicalLead },
}: PartSheetProps) {
  const t = useExtracted();
  const id = useId();
  const [name, setName] = useState(technicalLead?.name ?? "");
  const [qualification, setQualification] = useState(technicalLead?.qualification ?? "");

  return (
    <FactSheet
      busy={busy}
      description={description}
      disabled={name.trim() === "" || qualification.trim() === ""}
      done={t("Save")}
      later={later}
      onClose={onClose}
      onDone={() =>
        onSave({ technicalLead: { name: name.trim(), qualification: qualification.trim() } })
      }
      title={label}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-name`}>
          {t({ description: "[profile-or-buddy-name] A field: somebody's name.", message: "Name" })}
        </FieldLabel>
        <Input
          id={`${id}-name`}
          maxLength={MAX_NAME}
          onChange={(event) => setName(event.target.value)}
          value={name}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-qualification`}>
          {t({
            description:
              "Label of a field: what lets somebody answer for a safety training, such as an engineer's registration.",
            message: "Profession and registration",
          })}
        </FieldLabel>
        <Input
          id={`${id}-qualification`}
          maxLength={MAX_NAME}
          onChange={(event) => setQualification(event.target.value)}
          value={qualification}
        />
      </Field>
    </FactSheet>
  );
}
