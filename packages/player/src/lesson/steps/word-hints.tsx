"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { LightbulbIcon, MessageCircleMoreIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type PlayableWordHints } from "../lesson-player-types";

function WordHint({
  children,
  icon: Icon,
}: {
  children: React.ReactNode;
  icon: typeof LightbulbIcon;
}) {
  return (
    <p className="flex items-start gap-2">
      <LineMarker>
        <Icon aria-hidden="true" className="text-muted-foreground size-4" />
      </LineMarker>
      <span>{children}</span>
    </p>
  );
}

export function WordHints({ hints }: { hints: PlayableWordHints }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-2 text-sm" data-slot="lesson-word-hints">
      {hints.note && (
        <WordHint icon={LightbulbIcon}>
          <span className="sr-only">{t("Usage:")} </span>
          <LessonRichText text={hints.note} />
        </WordHint>
      )}

      {hints.pronunciationTip && (
        <WordHint icon={MessageCircleMoreIcon}>
          <span className="sr-only">{t("Pronunciation tip:")} </span>
          <LessonRichText text={hints.pronunciationTip} />
        </WordHint>
      )}
    </div>
  );
}
