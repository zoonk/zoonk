"use client";

import { type ReadingScript } from "@zoonk/utils/reading-script";
import { useExtracted } from "next-intl";
import { useId, useOptimistic } from "react";
import { PageSectionTitle } from "../_components/page";
import { useOptimisticSave } from "../_utils/use-optimistic-save";
import { ScriptChoices } from "../language-variety/script-choices";
import { usePlanScreen } from "./plan-context";

/** Saved for the learner, not as a plan change: the same lessons come back in the other script. */
export function PlanReadingScript() {
  const t = useExtracted();
  const titleId = useId();
  const { readingScript } = usePlanScreen().goal;
  const [shown, pick] = useOptimistic(readingScript?.script ?? null);
  const { isPending: isSaving, run } = useOptimisticSave();

  if (!readingScript) {
    return null;
  }

  const save = (script: ReadingScript) => {
    if (script === shown) {
      return;
    }

    run(
      () => pick(script),
      () => readingScript.onSave(script),
    );
  };

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <PageSectionTitle id={titleId}>
        {t({
          description:
            "[script-setting] Setting: the alphabet a language such as Serbian is shown in, Cyrillic or Latin",
          message: "Alphabet",
        })}
      </PageSectionTitle>

      <ScriptChoices
        choices={readingScript.choices}
        language={readingScript.language}
        onChange={save}
        readOnly={isSaving}
        value={shown}
      />
    </section>
  );
}
