"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { changeClosedMarkAction } from "@/lib/marks-actions";
import { useChange } from "@/lib/use-change";
import { isSameMark } from "@zoonk/core/schools/marks/typed-mark";
import { type Scale } from "@zoonk/core/schools/places/place-schema";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { MarkField, readField } from "./mark-field";
import { type GradeColumn, type GradeStudent, toSaved } from "./sheet-view";

const MAX_WHY = 300;

function readMark(scale: Scale, text: string) {
  const typed = readField(scale, text);
  return typed?.is === "mark" ? typed : null;
}

/** A mark in a term that's closed: the new one, or that it doesn't count, and why. It's never left blank. */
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
  const [excusedId, whyId] = [useId(), useId()];
  const { change, pending } = useChange();
  const was = toSaved(student.cells[column.id]);
  const [text, setText] = useState(was.is === "mark" ? String(was.value) : "");
  const [isExcused, setIsExcused] = useState(was.is === "excused");
  const [why, setWhy] = useState("");
  const typed = isExcused ? { is: "excused" as const } : readMark(scale, text);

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
                showSuccessToast(t("Changed. Both grades are kept."));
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
      <MarkField
        disabled={isExcused}
        label={column.title}
        onChange={setText}
        scale={scale}
        text={isExcused ? "" : text}
      />
      <Field orientation="horizontal">
        <Checkbox checked={isExcused} id={excusedId} onCheckedChange={setIsExcused} />
        <FieldLabel className="text-base font-normal" htmlFor={excusedId}>
          {t({ description: "A mark this student doesn't owe.", message: "Doesn’t count" })}
        </FieldLabel>
      </Field>
      <Field>
        <FieldLabel htmlFor={whyId}>
          {t({ description: "The reason for a decision or a change.", message: "Why?" })}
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
