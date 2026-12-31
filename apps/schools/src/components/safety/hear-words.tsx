"use client";

import { ReadAloudButton } from "@/components/family/read-aloud-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";

/** Heard only when it's pressed: the children around would hear it too. */
export function HearWords({ className, words }: { className?: string; words: readonly string[] }) {
  return (
    <span className={className}>
      <ReadAloudButton language={useAppLocale()} lines={words} />
    </span>
  );
}
