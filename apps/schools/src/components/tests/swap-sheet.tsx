"use client";

import { swapSheetsAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { useTestReasons } from "./use-test-reasons";

type Student = TestPage["students"][number];

/** Whose sheet it really is: the answers of the two trade places. */
export function SwapSheet({
  assignmentId,
  onClose,
  student,
  students,
}: {
  assignmentId: string;
  onClose: () => void;
  student: Student;
  students: readonly Student[];
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());
  const [toId, setToId] = useState<string | null>(null);

  return (
    <FormSheet
      action={t({ description: "[button] Two students' answers trade places.", message: "Swap" })}
      busy={pending}
      canSave={toId !== null}
      onClose={onClose}
      onSubmit={() =>
        toId &&
        change(
          (why) => swapSheetsAction({ assignmentId, fromId: student.enrollmentId, toId, why }),
          { onDone: onClose },
        )
      }
      title={t("Who wrote on it?")}
    >
      <div aria-label={t("Students")} className="flex flex-wrap gap-2" role="group">
        {students
          .filter(({ enrollmentId }) => enrollmentId !== student.enrollmentId)
          .map(({ enrollmentId, name }) => (
            <Toggle
              key={enrollmentId}
              onPressedChange={() => setToId(enrollmentId)}
              pressed={enrollmentId === toId}
              size="lg"
              variant="outline"
            >
              {name.short}
            </Toggle>
          ))}
      </div>
    </FormSheet>
  );
}
