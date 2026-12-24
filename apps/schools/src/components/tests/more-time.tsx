"use client";

import { giveMoreTimeAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Choices } from "../app/choices";
import { FormSheet } from "../app/form-sheet";
import { useTestReasons } from "./use-test-reasons";

const STEP = 5;
const MINUTES = [STEP, 10, 3 * STEP, 30];

/** Longer for everyone still answering, or for one of them. */
export function MoreTime({
  assignmentId,
  onClose,
  students,
}: {
  assignmentId: string;
  onClose: () => void;
  students: TestPage["students"];
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());
  const [minutes, setMinutes] = useState(STEP);
  const [enrollmentId, setEnrollmentId] = useState<string | null>(null);

  return (
    <FormSheet
      action={t({ description: "[button] Gives the work to the students.", message: "Give it" })}
      busy={pending}
      onClose={onClose}
      onSubmit={() =>
        change((why) => giveMoreTimeAction({ assignmentId, enrollmentId, minutes, why }), {
          onDone: () => {
            showSuccessToast(t("Given"));
            onClose();
          },
        })
      }
      title={t("More time")}
    >
      <Choices label={t("Minutes")}>
        {MINUTES.map((one) => (
          <Toggle
            key={one}
            onPressedChange={() => setMinutes(one)}
            pressed={one === minutes}
            size="lg"
            variant="outline"
          >
            {one}
          </Toggle>
        ))}
      </Choices>
      <Choices label={t("Who")}>
        <Toggle
          onPressedChange={() => setEnrollmentId(null)}
          pressed={enrollmentId === null}
          size="lg"
          variant="outline"
        >
          {t({ description: "Every student of the class.", message: "Everyone" })}
        </Toggle>
        {students
          .filter(({ state }) => state !== "notYet")
          .map((student) => (
            <Toggle
              key={student.enrollmentId}
              onPressedChange={() => setEnrollmentId(student.enrollmentId)}
              pressed={student.enrollmentId === enrollmentId}
              size="lg"
              variant="outline"
            >
              {student.name.short}
            </Toggle>
          ))}
      </Choices>
    </FormSheet>
  );
}
