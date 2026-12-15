"use client";

import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { QuietDisclosure } from "../_components/quiet-disclosure";
import {
  Suggestion,
  SuggestionAction,
  SuggestionActions,
  SuggestionContent,
  SuggestionHeader,
  SuggestionResult,
  SuggestionSaveError,
} from "../_components/suggestion";
import { PlanEffectDiff } from "../plan-diff/plan-effect-diff";
import { usePlanScreen } from "./plan-context";
import { useSkippedLessonsSentences } from "./use-skipped-lessons-sentences";
import { type SystemChange, useSystemChangeSentence } from "./use-system-change-sentence";

function TestedOutChangeCard({
  change,
  onUndo,
}: {
  change: Pick<PathChangeView, "canUndo" | "id" | "status" | "skippedLessons"> & SystemChange;
  onUndo: (changeId: string) => Promise<boolean>;
}) {
  const t = useExtracted();
  const title = useSystemChangeSentence()(change) ?? t("Plan updated");
  const sentences = useSkippedLessonsSentences();
  const [undone, setUndone] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const restored = undone || change.status === "undone";

  const undo = () =>
    startTransition(async () => {
      const saved = await untilNavigation(onUndo(change.id)).catch(() => false);

      if (saved === LEFT) {
        return;
      }

      setFailed(!saved);
      setUndone(saved);
    });

  return (
    <Suggestion answered={restored ? "undone" : false} data-slot="tested-out-change" label={title}>
      <SuggestionContent everyWidth>
        {restored ? (
          <SuggestionResult>{sentences.back(change.lessonsKnown)}</SuggestionResult>
        ) : (
          <>
            {change.skippedLessons ? (
              <QuietDisclosure label={title}>
                <ul className="text-muted-foreground text-sm">
                  {change.skippedLessons.map((lesson, index) => (
                    // oxlint-disable-next-line react/no-array-index-key -- A saved change has a fixed lesson order and titles can repeat.
                    <li key={index}>{lesson}</li>
                  ))}
                </ul>
              </QuietDisclosure>
            ) : (
              <>
                <SuggestionHeader>{title}</SuggestionHeader>
                <PlanEffectDiff effect={change.effect} summary={false} />
              </>
            )}
            {change.canUndo && (
              <SuggestionActions>
                <SuggestionAction
                  onClick={undo}
                  busy={pending}
                  icon={<Undo2Icon aria-hidden="true" />}
                  variant="outline"
                >
                  {t("Restore lessons")}
                </SuggestionAction>
              </SuggestionActions>
            )}
          </>
        )}
        {failed && <SuggestionSaveError />}
      </SuggestionContent>
    </Suggestion>
  );
}

export function PlanTestedOutChange() {
  const { actions, plan } = usePlanScreen();
  const change = plan.changes.find((candidate) => candidate.kind === "testedOut");

  if (!change || (!change.canUndo && change.status !== "undone")) {
    return null;
  }

  return (
    <TestedOutChangeCard
      change={change}
      key={change.id}
      onUndo={async (changeId) =>
        (await actions.decide({ changeId, status: "undone" })) === "saved"
      }
    />
  );
}
