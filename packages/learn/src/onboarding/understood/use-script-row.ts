"use client";

import { type ScriptChoice } from "@zoonk/utils/reading-script";
import { useExtracted } from "next-intl";
import { type GoalFacts, type UnderstoodRow } from "./use-understood-rows";

/** Only for a script the learner named: nobody else is asked how they read the language. */
export function useScriptRow() {
  const t = useExtracted();

  return ({
    choices,
    draft,
    language,
  }: {
    choices: readonly ScriptChoice[];
    draft: GoalFacts;
    language: string;
  }): UnderstoodRow | false => {
    const choice = choices.find((item) => item.code === draft.readingScript);

    return (
      Boolean(choice) && {
        editable: { key: "readingScript", kind: "script" },
        id: "readingScript",
        label: t({
          description:
            "[script-setting] Setting: the alphabet a language such as Serbian is shown in, Cyrillic or Latin",
          message: "Alphabet",
        }),
        script: { choices, language },
        value: choice?.name ?? "",
      }
    );
  };
}
