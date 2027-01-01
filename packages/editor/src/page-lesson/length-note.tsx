"use client";

import { type LessonDraft, getGoodLength } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { Button } from "@zoonk/ui/components/button";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTabValue } from "./use-tab-value";

/** Says once that a lesson is getting long. It never stops anyone. */
export function LengthNote({ draft }: { draft: LessonDraft }) {
  const t = useExtracted();
  const [said, setSaid] = useTabValue("page-lesson-length-said");
  const most = getGoodLength(draft);

  if (said || draft.screens.length <= most) {
    return null;
  }

  return (
    <div
      className="bg-muted/50 flex items-center justify-between gap-3 rounded-xl py-1.5 ps-4 pe-1.5"
      role="status"
    >
      <p className="text-sm">
        {t("Most people stop after {count} screens. Is there one they’d know without?", {
          count: String(most),
        })}
      </p>
      <Button aria-label={t("Close")} onClick={() => setSaid("1")} size="icon" variant="ghost">
        <XIcon aria-hidden="true" />
      </Button>
    </div>
  );
}
