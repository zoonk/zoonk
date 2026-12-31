"use client";

import { type CoverPicture } from "@zoonk/core/brands/lessons/company-course";
import { getIconLine } from "@zoonk/core/brands/lessons/cover-icon";
import { type CoverChoice, OWN_PICTURE } from "@zoonk/core/brands/lessons/cover-icons";
import { LessonCoverPicture } from "@zoonk/player/lesson/_components/lesson-cover-picture";
import { cn } from "@zoonk/ui/lib/utils";
import { ImagePlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { OwnPicture } from "./own-picture";

const WIDTH = 24;

/** What stands beside the lesson's title on the company's page, beside it here too. */
export function CoverField({
  cover,
  disabled,
  onOpen,
  picture,
  problemId,
}: {
  cover: CoverChoice | null;
  disabled: boolean;
  onOpen: () => void;
  picture: CoverPicture | null;
  /** Of the words that say it's missing, while they show. */
  problemId?: string;
}) {
  const t = useExtracted();
  const own = cover === OWN_PICTURE ? picture : null;

  return (
    <button
      aria-describedby={problemId}
      aria-label={cover ? t("Change the cover") : t("Pick a cover")}
      className={cn(
        "press focus-visible:ring-ring/50 ring-offset-background flex size-11 shrink-0 items-center justify-center rounded-lg ring-offset-2 outline-none focus-visible:ring-3 disabled:pointer-events-none",
        !own && "bg-muted/60 hover:bg-muted",
        !cover && "text-muted-foreground border border-dashed",
        problemId && "border-destructive text-destructive-text",
      )}
      disabled={disabled}
      onClick={onOpen}
      type="button"
    >
      {!cover && <ImagePlusIcon aria-hidden="true" className="size-5" />}
      {own && <OwnPicture className="size-full" picture={own} />}
      {cover && !own && (
        <LessonCoverPicture
          className="size-6"
          cover={{ icon: getIconLine(cover), picture: null }}
          width={WIDTH}
        />
      )}
    </button>
  );
}
