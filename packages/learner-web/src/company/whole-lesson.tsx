"use client";

import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useCopy } from "@zoonk/learn/_utils/use-copy";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CopyIcon, ScrollTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LessonScreens } from "./lesson-reading";
import { copyLessonMarkdown } from "./page-markdown";

const toUrl = (href: string) => new URL(href, globalThis.location.href).href;

/** As text, to keep beside an editor or to hand to an AI, which people do at a computer. */
function CopyLesson({ lesson }: { lesson: PlayableLibraryLesson }) {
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

/** The lesson on one page over the lesson itself: to skim it first, or to find a command again. */
export function WholeLesson({
  hasName = false,
  lesson,
}: {
  /** Says what it does in words, where there's room for them. */
  hasName?: boolean;
  lesson: PlayableLibraryLesson;
}) {
  const t = useExtracted();

  const name = t({
    description:
      "A small button at the top of a company's lesson, which opens all its screens on one page.",
    message: "See the whole lesson",
  });

  return (
    <Drawer>
      <DrawerTrigger
        render={
          <Button
            aria-label={hasName ? undefined : name}
            className={cn(
              "text-muted-foreground shrink-0",
              hasName && "self-start whitespace-nowrap",
            )}
            edge={hasName ? "start" : undefined}
            icon={<ScrollTextIcon aria-hidden="true" />}
            size={hasName ? "default" : "icon-bar"}
            variant="ghost"
          />
        }
      >
        {hasName && name}
      </DrawerTrigger>
      <DrawerPopup
        className="max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-4rem)] sm:max-w-3xl"
        opensOnField={false}
      >
        <SheetHeader>
          <DrawerTitle className="company-title text-2xl leading-8">{lesson.title}</DrawerTitle>
          <CopyLesson lesson={lesson} />
        </SheetHeader>
        <DrawerContent className="pt-3 text-base" lang={lesson.language}>
          <LessonScreens lesson={lesson} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
