"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { capitalizeFirst } from "@zoonk/utils/string";
import { PlayerContentFrame } from "../../components/step-layouts";
import { useTermHighlighter } from "../_components/lesson-step-text";

/**
 * What came out and why, on a screen a whole class looks at, which has no bar to say it in. Its room is
 * there from the start, so nothing moves or shrinks when it comes.
 */
export function BoardResult({
  isShown,
  line,
  word,
}: {
  isShown: boolean;
  line: string;
  word?: string | null;
}) {
  const highlighter = useTermHighlighter();

  return (
    <PlayerContentFrame
      aria-hidden={!isShown || undefined}
      className={cn("flex flex-col gap-1 pt-2 pb-4", !isShown && "invisible")}
      data-slot="board-result"
    >
      {word && <p className="text-lg font-semibold">{capitalizeFirst(word)}</p>}
      <p className={cn("text-lg leading-relaxed", highlighter)}>
        <LessonRichText text={line} />
      </p>
    </PlayerContentFrame>
  );
}
