"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { LightbulbIcon, UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLessonPlayerConfig } from "../lesson-player-context";

/**
 * The learner's own example when it's ready as the screen shows, otherwise the everyday one every
 * learner reads, which then stays: a sentence never changes under someone reading it.
 */
export function ExampleLine({ everyday, stepId }: { everyday?: string; stepId: string }) {
  const t = useExtracted();
  const own = useLessonPlayerConfig().exampleLines.get(stepId);
  const showsOwn = useFirstValue(Boolean(own) || !everyday);
  const line = showsOwn ? own : everyday;

  if (!line) {
    return null;
  }

  const Icon = showsOwn ? UserRoundIcon : LightbulbIcon;

  return (
    <aside
      aria-label={showsOwn ? t("Your example") : t("Everyday example")}
      className="border-border flex items-start gap-3 border-s-2 ps-4 text-base leading-relaxed"
    >
      <Icon aria-hidden="true" className="text-muted-foreground mt-1 size-4 shrink-0" />
      <p>
        <LessonRichText text={line} />
      </p>
    </aside>
  );
}
