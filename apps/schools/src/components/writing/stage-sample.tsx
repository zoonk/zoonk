"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type WritingStage } from "@zoonk/core/schools/places/writing-stages-schema";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";

/** What teachers call a stage, in the reader's language or the class's. */
export function useStageName(languages: string[]): (stage: Pick<WritingStage, "name">) => string {
  const language = useAppLocale();
  return ({ name }) => readName({ language, languages, name });
}

/** A word as a child at this stage writes it, or the stage's name where nobody published one. */
export function StageSample({
  className,
  name,
  stage: { sample },
}: {
  className?: string;
  name: string;
  stage: Pick<WritingStage, "sample">;
}) {
  return sample ? (
    <span className={cn("wrap-anywhere", className)}>
      <span
        aria-hidden="true"
        className="font-['Chalkboard_SE','Comic_Sans_MS',casual,cursive]"
        translate="no"
      >
        {sample}
      </span>
      <span className="sr-only">{name}</span>
    </span>
  ) : (
    <span className={cn("text-base", className)}>{name}</span>
  );
}
