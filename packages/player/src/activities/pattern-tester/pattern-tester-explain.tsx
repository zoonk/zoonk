"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ACTIVITY_CARD_CLASS } from "../_components/activity-canvas";
import { type ActivityCheckedProps } from "../activity-renderer";
import { shownFormula } from "./formula-notation";
import { PatternHint } from "./pattern-hints";
import { inputNames } from "./pattern-state";

/** Every hint and a pattern or formula that passes, for an answer that still fails an example. */
export function PatternTesterExplain({ content }: ActivityCheckedProps<"patternTester">) {
  const t = useExtracted();
  const { fields } = content;
  const isRegex = fields.mode === "regex";

  return (
    <div className="flex flex-col gap-4" data-slot="activity-explain">
      {fields.hints.length > 0 && (
        <ul className="flex flex-col gap-2">
          {fields.hints.map((hint) => (
            <PatternHint hint={hint} key={hint.mistake} literalNumbers={isRegex} />
          ))}
        </ul>
      )}

      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground text-sm font-medium">
          {isRegex ? t("A pattern that works") : t("A formula that works")}
        </p>
        <code className={cn(ACTIVITY_CARD_CLASS, "w-fit font-mono text-base break-all")}>
          {isRegex
            ? `/${fields.solution}/`
            : shownFormula({ names: inputNames(fields), solution: fields.solution })}
        </code>
      </div>
    </div>
  );
}
