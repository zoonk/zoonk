"use client";

import {
  VerdictBar,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarVerdict,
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

/**
 * What came out of something the learner pressed or tried, on a drawing or a tool: what it was
 * (`word`) and why, or what to change (`line`). A try that didn't work is never a mistake: the tool
 * still holds it, and the learner goes on from there.
 */
export function TryResult({
  isReplaying = false,
  line,
  onReplay,
  tone = "almost",
  word,
}: {
  isReplaying?: boolean;
  line?: React.ReactNode;
  /** Left out where nothing moved or sounded, so there's nothing to see again. */
  onReplay?: () => void;
  tone?: VerdictTone;
  word?: string | null;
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
          {word ? (
            <VerdictBarWord>{capitalizeFirst(word)}</VerdictBarWord>
          ) : (
            <VerdictBarVerdict verdict="incorrect" />
          )}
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
        {line && (
          <VerdictBarReason className={highlighter ?? undefined}>
            {typeof line === "string" ? <LessonRichText text={line} /> : line}
          </VerdictBarReason>
        )}
      </VerdictBar>
    </BottomBarBand>
  );
}
