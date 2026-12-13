"use client";

import { safeAsync } from "@zoonk/utils/error";
import { type ReadingScript } from "@zoonk/utils/reading-script";
import { useExtracted } from "next-intl";
import { useId, useTransition } from "react";
import { PageSectionTitle } from "../_components/page";
import { useChangeSaveFailed } from "../_components/save-error";
import { ScriptChoices } from "../language-variety/script-choices";
import { usePlanScreen } from "./plan-context";
import { useTappedChoice } from "./use-tapped-choice";

/** Saved for the learner, not as a plan change: the same lessons come back in the other script. */
export function PlanReadingScript() {
  const t = useExtracted();
  const titleId = useId();
  const { readingScript } = usePlanScreen().goal;
  const picked = useTappedChoice(readingScript?.script ?? null);
  const saveFailed = useChangeSaveFailed();
  const [isSaving, startSaving] = useTransition();

  if (!readingScript) {
    return null;
  }

  const save = (script: ReadingScript) => {
    if (script === picked.shown) {
      return;
    }

    const showSaved = picked.pick(script);

    startSaving(async () => {
      const { data: saved } = await safeAsync(() => readingScript.onSave(script));

      // Updates after an `await` join the transition only when started in one again.
      startSaving(() => {
        if (!saved) {
          saveFailed();
        }

        showSaved();
      });
    });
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
        value={picked.shown}
      />
    </section>
  );
}
