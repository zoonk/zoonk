"use client";

import {
  VerdictBar,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarWord,
  type VerdictTone,
} from "@zoonk/learn/_components/verdict-bar";
import { VerdictBarEnd } from "@zoonk/learn/_components/verdict-bar-end";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { BottomBarBand } from "@zoonk/ui/components/bottom-bar-band";
import { Button } from "@zoonk/ui/components/button";
import { capitalizeFirst } from "@zoonk/utils/string";
import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTermHighlighter } from "../_components/lesson-step-text";
import { useLessonPlayer } from "../lesson-player-context";

export function DrawnResult({
  isReplaying,
  line,
  onReplay,
  tone,
  word,
}: {
  isReplaying: boolean;
  line: string;
  /** Left out where the drawing stayed as it was, so there's nothing to see again. */
  onReplay?: () => void;
  tone: VerdictTone;
  word: string;
}) {
  const t = useExtracted();
  const highlighter = useTermHighlighter();
  const { state } = useLessonPlayer();

  return (
    <BottomBarBand arrives={!state.reviewing} tone={tone}>
      <VerdictBar
        aria-label={t({
          description: "[result-label] Names the bar with a try's result, for screen readers.",
          message: "What happened",
        })}
        tone={tone}
      >
        <VerdictBarHeader>
          <VerdictBarWord>{capitalizeFirst(word)}</VerdictBarWord>
          {onReplay && (
            <VerdictBarEnd>
              <Button
                aria-label={t("See it again")}
                className="hit-area relative -my-1.25 ms-auto"
                data-verdict-end=""
                disabled={isReplaying}
                edge="end"
                focusableWhenDisabled
                onClick={onReplay}
                size="icon-sm"
                variant="ghost"
              >
                <RotateCcwIcon aria-hidden="true" />
              </Button>
            </VerdictBarEnd>
          )}
        </VerdictBarHeader>
        <VerdictBarReason className={highlighter ?? undefined}>
          <LessonRichText text={line} />
        </VerdictBarReason>
      </VerdictBar>
    </BottomBarBand>
  );
}
