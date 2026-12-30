"use client";

import { GOOD_LENGTH, type LessonKind } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { tabStorage } from "@zoonk/learn/_utils/device-storage";
import { Button } from "@zoonk/ui/components/button";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

const SAID_KEY = "page-lesson-length-said";

/** Says once that a lesson is getting long. It never stops anyone. */
export function LengthNote({ kind, screens }: { kind: LessonKind; screens: number }) {
  const t = useExtracted();
  const [isSaid, setIsSaid] = useState(() => tabStorage.get(SAID_KEY) !== null);
  const most = GOOD_LENGTH[kind];

  if (isSaid || screens <= most) {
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
      <Button
        aria-label={t("Close")}
        onClick={() => {
          tabStorage.set(SAID_KEY, "1");
          setIsSaid(true);
        }}
        size="icon"
        variant="ghost"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </div>
  );
}
