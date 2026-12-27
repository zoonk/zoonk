"use client";

import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { QuietDisclosure } from "../_components/quiet-disclosure";
import {
  Suggestion,
  SuggestionAction,
  SuggestionActions,
  SuggestionContent,
  SuggestionHeader,
  SuggestionResult,
} from "../_components/suggestion";
import { PlanEffectDiff } from "../plan-diff/plan-effect-diff";
import { usePlanScreen } from "./plan-context";
import { UndoRefusedNote } from "./undo-refused-note";
import { useSkippedLessonsSentences } from "./use-skipped-lessons-sentences";
import { type SystemChange, useSystemChangeSentence } from "./use-system-change-sentence";
import { useUndoChange } from "./use-undo-change";

function TestedOutChangeCard({
  change,
}: {
  change: Pick<PathChangeView, "canUndo" | "id" | "status" | "skippedLessons"> & SystemChange;
}) {
  const t = useExtracted();
  const title = useSystemChangeSentence()(change) ?? t("Plan updated");
  const sentences = useSkippedLessonsSentences();
  const [undone, setUndone] = useState(false);
  const { isPending, refused, undo } = useUndoChange({ change, onUndone: () => setUndone(true) });
  const restored = undone || change.status === "undone";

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
            {refused && <UndoRefusedNote />}
            {change.canUndo && !refused && (
              <SuggestionActions>
                <SuggestionAction
                  onClick={undo}
                  busy={isPending}
                  icon={<Undo2Icon aria-hidden="true" />}
                  variant="outline"
                >
                  {t("Undo")}
                </SuggestionAction>
              </SuggestionActions>
            )}
          </>
        )}
      </SuggestionContent>
    </Suggestion>
  );
}

export function PlanTestedOutChange() {
  const { plan } = usePlanScreen();
  const change = plan.changes.find((candidate) => candidate.kind === "testedOut");

  if (!change || (!change.canUndo && change.status !== "undone")) {
    return null;
  }

  return <TestedOutChangeCard change={change} key={change.id} />;
}
