"use client";

import { type GiveTo, getShowLessonPath } from "@/lib/school-paths";
import { type ToGive } from "@zoonk/core/schools/work/get-to-give";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { EyeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TextPreview } from "../reading/text-preview";

type What = NonNullable<ToGive["what"]>;

const LOOK_CLASS = "bg-background";

function WhatItAsks({ what }: { what: Exclude<What, { kind: "lesson" }> }) {
  return what.kind === "readAloud" ? (
    <TextPreview text={what} />
  ) : (
    <ol className="divide-border/60 flex flex-col divide-y">
      {what.questions.map(({ itemId, text }, index) => (
        <li className="flex gap-3 py-3 leading-6" key={itemId}>
          <span
            aria-hidden="true"
            className="text-muted-foreground w-5 shrink-0 font-mono text-sm leading-6 tabular-nums"
          >
            {index + 1}
          </span>
          <span className="min-w-0 wrap-anywhere">{text}</span>
        </li>
      ))}
    </ol>
  );
}

/** What's about to go out, on the corner of its picture, so nobody sends what they haven't seen. */
export function LookFirst({
  classId,
  classSubjectId,
  to,
  what,
}: {
  classId: string;
  classSubjectId: string;
  to: GiveTo;
  what: What;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  const words = t({
    description: "[button] Shows a teacher the work they're about to give.",
    message: "See it first",
  });

  if (what.kind === "lesson") {
    return (
      <LearnLink
        aria-label={words}
        className={buttonVariants({ className: LOOK_CLASS, size: "icon-lg", variant: "ghost" })}
        href={getShowLessonPath({
          classId,
          from: "giving",
          lessonId: what.lessonId,
          subjectId: classSubjectId,
          to,
        })}
      >
        <EyeIcon aria-hidden="true" />
      </LearnLink>
    );
  }

  return (
    <>
      <Button
        aria-haspopup="dialog"
        aria-label={words}
        className={LOOK_CLASS}
        icon={<EyeIcon aria-hidden="true" />}
        onClick={() => setIsOpen(true)}
        size="icon-lg"
        variant="ghost"
      />
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup opensOnField={false}>
          <SheetHeader>
            <DrawerTitle>{what.title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent>
            <WhatItAsks what={what} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
