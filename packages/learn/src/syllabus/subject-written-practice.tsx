"use client";

import { type WrittenPractice } from "@zoonk/core/plans/written-practice-contract";
import { LEFT, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";
import { useChangeSaveFailed } from "../_components/save-error";
import { WrittenCadenceChoice } from "../plan/written-cadence";
import { type SubjectActions } from "./subject-not-planned";
import { type SyllabusSubject } from "./syllabus-types";

export function SubjectWrittenPractice({
  actions,
  practice,
  subject,
}: {
  actions: SubjectActions;
  practice: WrittenPractice | null;
  subject: SyllabusSubject;
}) {
  const saveFailed = useChangeSaveFailed();
  const [isPending, startTransition] = useTransition();

  if (
    subject.extra ||
    subject.notPlannedReason ||
    !practice ||
    !subject.areas.some((area) => practice.parts.includes(area))
  ) {
    return null;
  }

  return (
    <div>
      <WrittenCadenceChoice
        onChange={(cadence, answered) => {
          startTransition(async () => {
            const { data: saved } = await safeAsync(() =>
              untilNavigation(actions.setWrittenCadence(cadence)),
            );

            if (saved === LEFT) {
              answered();
              return;
            }

            // Updates after an `await` join the transition only when started in one again.
            startTransition(() => {
              if (!saved) {
                saveFailed();
              }

              answered();
            });
          });
        }}
        pending={isPending}
        practice={practice}
      />
    </div>
  );
}
