"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { changeClosedMarkAction } from "@/lib/marks-actions";
import { useChange } from "@/lib/use-change";
import { isSameMark } from "@zoonk/core/schools/marks/typed-mark";
import { type Scale } from "@zoonk/core/schools/places/place-schema";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { MarkField, readField } from "./mark-field";
import { type GradeColumn, type GradeStudent, toSaved } from "./sheet-view";

const MAX_WHY = 300;

/** A mark in a term that's closed: the new one, and why. Both values stay in the history. */
export function ClosedMarkSheet({
  classSubjectId,
  column,
  onClose,
  scale,
  student,
}: {
  classSubjectId: string;
  column: GradeColumn;
  onClose: () => void;
  scale: Scale;
  student: GradeStudent;
}) {
  const t = useExtracted();
  const whyId = useId();
  const { change, pending } = useChange();
  const was = toSaved(student.cells[column.id]);
  const [text, setText] = useState(was.is === "mark" ? String(was.value) : "");
  const [why, setWhy] = useState("");
  const typed = readField(scale, text);

  return (
    <FormSheet
      busy={pending}
      canSave={typed !== null && !isSameMark(typed, was) && why.trim() !== ""}
      onClose={onClose}
      onSubmit={() => {
        if (typed) {
          change(
            () =>
              changeClosedMarkAction({
                classSubjectId,
                mark: { columnId: column.id, enrollmentId: student.enrollmentId, typed, was },
                why: why.trim(),
              }),
            {
              onDone: () => {
                onClose();
                showSuccessToast(t("Changed. Both are in the history."));
              },
              why: {
                changedMeanwhile: t("Someone else just changed it. Open it again."),
                yearClosed: t("This school year is closed."),
              },
            },
          );
        }
      }}
      title={student.name.full}
    >
      <MarkField label={column.title} onChange={setText} scale={scale} text={text} />
      <Field>
        <FieldLabel htmlFor={whyId}>
          {t({ description: "[label] The reason for a decision or a change.", message: "Why?" })}
        </FieldLabel>
        <Input
          id={whyId}
          maxLength={MAX_WHY}
          onChange={(event) => setWhy(event.target.value)}
          value={why}
        />
      </Field>
    </FormSheet>
  );
}
