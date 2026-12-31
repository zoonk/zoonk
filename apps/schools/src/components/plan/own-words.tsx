"use client";

import { writePlanWordsAction } from "@/lib/plan-actions";
import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePlanReasons } from "./use-plan-reasons";

const MOST_WORDS = 5000;

/** The teacher's own plan, for a class with none of ours. It saves by itself when they leave the box. */
export function OwnWords({
  mayWrite,
  revision,
  sessionId,
  words: saved,
}: {
  mayWrite: boolean;
  revision: number;
  sessionId: string;
  words: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const [words, setWords] = useState(saved);

  const { change } = useChange(usePlanReasons(), {
    onRefused: { changedElsewhere: () => router.refresh() },
  });

  const label = t({ description: "Where a teacher writes a class's plan.", message: "Your plan" });

  if (!mayWrite) {
    return saved && <p className="max-w-column text-base leading-7 whitespace-pre-line">{saved}</p>;
  }

  return (
    <Textarea
      aria-label={label}
      className="max-w-column min-h-60 text-base leading-7"
      maxLength={MOST_WORDS}
      onBlur={() => {
        if (words.trim() !== saved) {
          change(() => writePlanWordsAction({ revision, sessionId, words }));
        }
      }}
      onChange={(event) => setWords(event.target.value)}
      placeholder={label}
      value={words}
    />
  );
}
