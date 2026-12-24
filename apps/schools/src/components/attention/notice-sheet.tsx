"use client";

import { Checkbox } from "@zoonk/ui/components/checkbox";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { type AbsenceNotice } from "./talk-actions";

/**
 * The letter leaves the school, and a step may be about more than absences, so none goes in until whoever
 * signs it picks it.
 */
export function NoticeSheet({
  notice,
  onClose,
  onPrint,
}: {
  notice: AbsenceNotice;
  onClose: () => void;
  onPrint: (steps: string[]) => void;
}) {
  const t = useExtracted();
  const id = useId();
  const { steps } = notice.done;
  const [picked, setPicked] = useState<string[]>([]);

  return (
    <FormSheet
      action={t("Print")}
      busy={false}
      onClose={onClose}
      onSubmit={() => onPrint(steps.filter((step) => picked.includes(step)))}
      title={t({
        description: "Picks which steps the school took go in a letter about a student's absences.",
        message: "What the notice says you did",
      })}
    >
      <div className="flex flex-col gap-4">
        {steps.map((step, index) => (
          <Field key={step} orientation="horizontal">
            <Checkbox
              checked={picked.includes(step)}
              id={`${id}-${index}`}
              onCheckedChange={(checked) =>
                setPicked(checked ? [...picked, step] : picked.filter((one) => one !== step))
              }
            />
            <FieldLabel className="text-base font-normal wrap-anywhere" htmlFor={`${id}-${index}`}>
              {step}
            </FieldLabel>
          </Field>
        ))}
      </div>
    </FormSheet>
  );
}
