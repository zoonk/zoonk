"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useExtracted } from "next-intl";

export function FeedbackReason({ card, reason }: { card?: string; reason: string }) {
  const t = useExtracted();

  return (
    <>
      {card && <>{t("“{card}”", { card })} </>}
      <LessonRichText text={reason} />
    </>
  );
}
