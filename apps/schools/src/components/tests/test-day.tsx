"use client";

import { changeTestDayAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { TestWhen, type When, isGoodWhen } from "./test-when";
import { useTestReasons } from "./use-test-reasons";

/** Another day for a test on paper or cards, which students and families are told. */
export function TestDay({
  assignmentId,
  onClose,
  test: { day, firstDay, round, today },
}: {
  assignmentId: string;
  onClose: () => void;
  test: Pick<TestPage, "day" | "firstDay" | "round" | "today">;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());
  const last = round?.lastDay;
  const from = round ? firstDay : today;
  const [when, setWhen] = useState<When>({ day: day ?? "", ends: "", lastDay: "", starts: "" });

  return (
    <FormSheet
      busy={pending}
      canSave={isGoodWhen({ hasHours: false, last, today: from, when })}
      onClose={onClose}
      onSubmit={() =>
        change(() => changeTestDayAction({ assignmentId, day: when.day || null }), {
          onDone: onClose,
        })
      }
      title={t("Another day")}
    >
      <TestWhen hasHours={false} last={last} onChange={setWhen} today={from} when={when} />
    </FormSheet>
  );
}
