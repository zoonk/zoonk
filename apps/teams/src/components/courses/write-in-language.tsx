"use client";

import { useLanguageInSentence } from "@/components/given/given-title";
import { useChange } from "@/components/use-change";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

/** The press that has something written in a language some people read, and about what it costs. */
export function WriteInLanguage({
  cost,
  language,
  lessons,
  onAsked,
  write,
}: {
  cost: WritingCost;
  language: string;
  /** How many lessons it comes to. */
  lessons: number;
  onAsked?: () => Promise<void>;
  write: () => Promise<TeamsAnswer<unknown>>;
}) {
  const t = useExtracted();
  const nameOf = useLanguageInSentence();
  const toPrice = useWritingPrice(cost);
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();

  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button
        busy={pending}
        onClick={() =>
          change(
            async () => {
              const asked = await write();
              await onAsked?.();
              return asked;
            },
            { refusals },
          )
        }
        size="sm"
        variant="outline"
      >
        {t({
          description:
            "A button. Has a course written in a language some people read. {language} is that language.",
          message: "Write it in {language}",
          values: { language: nameOf(language) },
        })}
      </Button>
      {cost.kind === "company" && toPrice(lessons, { isTranslation: true })}
    </span>
  );
}
