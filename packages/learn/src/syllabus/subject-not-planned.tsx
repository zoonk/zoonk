"use client";

import { type WrittenPractice } from "@zoonk/core/plans/written-practice-contract";
import { Button } from "@zoonk/ui/components/button";
import { LEFT, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { safeAsync } from "@zoonk/utils/error";
import { CircleMinusIcon, ListPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { NoticeCard } from "../_components/notice-card";
import { useChangeSaveFailed } from "../_components/save-error";
import { type NotPlannedReason, type SyllabusSubject } from "./syllabus-types";

/** Each resolves to whether it was saved. */
export type SubjectActions = {
  restore: (areas: string[]) => Promise<boolean>;
  setWrittenCadence: (cadence: WrittenPractice["cadence"]) => Promise<boolean>;
  /** Starts a written task of this part and opens it; false when it couldn't. */
  write?: () => Promise<boolean>;
};

function RestoreButton({
  areas,
  restore,
}: {
  areas: string[];
  restore: SubjectActions["restore"];
}) {
  const t = useExtracted();
  const saveFailed = useChangeSaveFailed();
  const [isPending, startTransition] = useTransition();

  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        busy={isPending}
        icon={<ListPlusIcon aria-hidden="true" />}
        size="sm"
        onClick={() =>
          startTransition(async () => {
            const { data: restored } = await safeAsync(() => untilNavigation(restore(areas)));

            if (restored === LEFT) {
              return;
            }

            if (!restored) {
              saveFailed();
            }
          })
        }
        variant="outline"
      >
        {t("Add it back")}
      </Button>
    </div>
  );
}

function useReasonLine(isModule: boolean) {
  const t = useExtracted();

  return function reasonLine(reason: NotPlannedReason | null): string | null {
    switch (reason) {
      case "skipped":
        return isModule
          ? t({
              description:
                "On a module's page, on a plan that isn't for an exam: the learner took this module out of their plan. Followed by a button to add it back.",
              message: "You took this module out of your plan.",
            })
          : t("You took this subject out of your plan.");
      case "missing":
        return isModule
          ? t({
              description:
                "On a module's page, on a plan that isn't for an exam: no lesson of the plan teaches this module yet.",
              message: "This module isn't in your plan yet.",
            })
          : t("This subject isn't in your plan yet.");
      case "known":
      case "pastBasics":
      case "skippedBase":
      case null:
        return null;
      default:
        return reason satisfies never;
    }
  };
}

export function NotPlannedCallout({
  actions,
  isModule,
  subject,
}: {
  actions: SubjectActions;
  isModule: boolean;
  subject: SyllabusSubject;
}) {
  const reason = subject.notPlannedReason;
  const line = useReasonLine(isModule)(reason);

  if (!line) {
    return null;
  }

  return (
    <NoticeCard>
      <CircleMinusIcon aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <p>{line}</p>
        {reason === "skipped" && <RestoreButton areas={subject.areas} restore={actions.restore} />}
      </div>
    </NoticeCard>
  );
}
