"use client";

import { type GiveTo, getShowLessonPath } from "@/lib/school-paths";
import { type ToGive } from "@zoonk/core/schools/work/get-to-give";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useState } from "react";
import { OpenLineButton, OpenLineLink } from "../look/open-line";
import { TextPreview } from "../reading/text-preview";
import { PracticeQuestions } from "./practice-questions";

type What = NonNullable<ToGive["what"]>;

function WhatItAsks({ what }: { what: Exclude<What, { kind: "lesson" }> }) {
  return what.kind === "readAloud" ? (
    <TextPreview text={what} />
  ) : (
    <PracticeQuestions questions={what.questions} />
  );
}

/** What's about to go out, a press from being read, so nobody sends what they haven't seen. */
export function LookFirst({
  children,
  classId,
  classSubjectId,
  to,
  what,
}: {
  /** What it is, in a line: "Practice, 3 questions". */
  children: string;
  classId: string;
  classSubjectId: string;
  to: GiveTo;
  what: What;
}) {
  const [isOpen, setIsOpen] = useState(false);

  if (what.kind === "lesson") {
    return (
      <OpenLineLink
        href={getShowLessonPath({
          classId,
          from: "giving",
          lessonId: what.lessonId,
          subjectId: classSubjectId,
          to,
        })}
      >
        {children}
      </OpenLineLink>
    );
  }

  return (
    <>
      <OpenLineButton aria-haspopup="dialog" onClick={() => setIsOpen(true)}>
        {children}
      </OpenLineButton>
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
