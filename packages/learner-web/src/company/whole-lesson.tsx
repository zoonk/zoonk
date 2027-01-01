"use client";

import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { ScrollTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LessonScreens } from "./lesson-reading";

/** The lesson on one page over the lesson itself: to skim it first, or to find a command again. */
export function WholeLesson({ lesson }: { lesson: PlayableLibraryLesson }) {
  const t = useExtracted();

  return (
    <Drawer>
      <DrawerTrigger
        render={
          <Button
            aria-label={t({
              description:
                "A small button at the top of a company's lesson, which opens all its screens on one page.",
              message: "See the whole lesson",
            })}
            className="text-muted-foreground shrink-0"
            size="icon-bar"
            variant="ghost"
          />
        }
      >
        <ScrollTextIcon aria-hidden="true" />
      </DrawerTrigger>
      <DrawerPopup
        className="max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-4rem)] sm:max-w-3xl"
        opensOnField={false}
      >
        <SheetHeader>
          <DrawerTitle>{lesson.title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-9 pt-3 text-base" lang={lesson.language}>
          <LessonScreens steps={lesson.steps} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
