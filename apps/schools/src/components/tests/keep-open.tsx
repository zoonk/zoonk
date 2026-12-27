"use client";

import { keepTestOpenAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { TextField } from "../app/text-field";
import { useTestReasons } from "./use-test-reasons";

/** A later last day for a test on screens, for whoever was away. */
export function KeepOpen({
  assignmentId,
  onClose,
  test: { day, lastDay, today },
}: {
  assignmentId: string;
  onClose: () => void;
  test: Pick<TestPage, "day" | "lastDay" | "today">;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());
  const closes = lastDay ?? day ?? today;
  const from = closes > today ? closes : today;
  const [until, setUntil] = useState(addIsoDays({ day: from, days: 1 }));

  return (
    <FormSheet
      busy={pending}
      canSave={until >= from}
      onClose={onClose}
      onSubmit={() =>
        change(() => keepTestOpenAction({ assignmentId, day: until, ends: null }), {
          onDone: onClose,
        })
      }
      title={t("Keep it open")}
    >
      <TextField label={t("Last day")} min={from} onChange={setUntil} type="date" value={until} />
    </FormSheet>
  );
}
