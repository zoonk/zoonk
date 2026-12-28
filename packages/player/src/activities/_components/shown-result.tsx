"use client";

import { useEffect, useEffectEvent } from "react";
import { TryResult } from "../../lesson/feedback/try-result";
import { type ShownWords } from "../activity-renderer";

/** What the bar says once a tool has done its thing by itself: the lesson's words, or the tool's own. */
export function ShownResult({
  line,
  onReplay,
  shown,
  word,
}: {
  line?: React.ReactNode;
  onReplay: () => void;
  shown?: ShownWords;
  word?: string;
}) {
  const finish = useEffectEvent(() => shown?.onDone());

  // It's on the screen only once the tool has finished.
  useEffect(() => finish(), []);

  return (
    <TryResult
      line={shown?.line ?? line}
      onReplay={onReplay}
      tone="neutral"
      word={shown?.word ?? word}
    />
  );
}
