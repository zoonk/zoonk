"use client";

import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { useCopy } from "@zoonk/learn/_utils/use-copy";
import { Button } from "@zoonk/ui/components/button";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { copyLessonMarkdown } from "./page-markdown";

export { LessonScreens } from "./lesson-reading";

const toUrl = (href: string) => new URL(href, globalThis.location.href).href;

/** As text, to keep beside an editor or to hand to an AI, which people do at a computer. */
export function CopyLesson({ lesson }: { lesson: PlayableLibraryLesson }) {
  const t = useExtracted();
  const { copy, isCopied } = useCopy();

  return (
    <Button
      className="text-muted-foreground hidden self-start pointer-fine:inline-flex"
      edge="start"
      icon={isCopied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
      onClick={() => void copy(copyLessonMarkdown(lesson, toUrl))}
      size="sm"
      variant="ghost"
    >
      {isCopied
        ? t("Copied")
        : t({
            description:
              "A button over a company's whole lesson, which copies its words and its code as text.",
            message: "Copy lesson",
          })}
    </Button>
  );
}
