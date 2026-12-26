"use client";

import { useChange } from "@/components/use-change";
import { answerLawQuestionAction } from "@/lib/actions/required-actions";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

/** Somebody who didn't know may know by now, and it can settle what's on the list as "maybe". */
export function AskAgain({ company }: { company: string }) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <Button
      busy={pending}
      className="w-fit"
      edge="start"
      onClick={() =>
        change(() => answerLawQuestionAction({ company, input: { answer: { kind: "askAgain" } } }))
      }
      variant="ghost"
    >
      {t({
        description:
          "A button. Asks a company again the questions it answered with “I don’t know”.",
        message: "Answer what I left out",
      })}
    </Button>
  );
}
