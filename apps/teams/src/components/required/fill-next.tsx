"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { useAskParts } from "./use-ask-parts";

/** For a training that's taught somewhere else, which nobody can be given here. */
export function FillNext(asked: Parameters<typeof useAskParts>[0]) {
  const t = useExtracted();
  const { ask, sheet } = useAskParts(asked);

  return (
    asked.rows.some((row) => row.isMissing) && (
      <>
        <EnterButton
          onClick={() =>
            ask(() => {
              /* empty */
            })
          }
        >
          {t({
            description:
              "Over what a company has to say before it can give a law's course, such as its policy and who to tell.",
            message: "Fill these in",
          })}
        </EnterButton>
        {sheet}
      </>
    )
  );
}
