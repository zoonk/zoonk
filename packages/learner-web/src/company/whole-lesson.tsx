"use client";

import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { createOpensOnDemand } from "@zoonk/learn/_utils/opens-on-demand";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { cn } from "@zoonk/ui/lib/utils";
import { ScrollTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const useLessonText = createOpensOnDemand(() => import("./whole-lesson-text"));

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
  const { isOpen, loaded: text, setOpen } = useLessonText();

  const name = t({
    description:
      "A small button at the top of a company's lesson, which opens all its screens on one page.",
    message: "See the whole lesson",
  });

  return (
    <Drawer onOpenChange={setOpen} open={isOpen}>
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
          {text && <text.CopyLesson lesson={lesson} />}
        </SheetHeader>
        <DrawerContent className="pt-3 text-base" lang={lesson.language}>
          {text ? <text.LessonScreens lesson={lesson} /> : <RowsSkeleton />}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
