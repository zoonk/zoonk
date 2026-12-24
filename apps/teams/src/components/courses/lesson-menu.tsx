"use client";

import { MoreMenu } from "@/components/more-menu";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AskForChangeSheet, useAskLabel } from "./ask-for-change";

/** In a lesson somebody edits by hand: having it written again instead. */
export function LessonMenu(
  asked: Pick<
    React.ComponentProps<typeof AskForChangeSheet>,
    "company" | "cost" | "lessonId" | "trainingId"
  >,
) {
  const t = useExtracted();
  const label = useAskLabel();
  const [isAsking, setIsAsking] = useState(false);

  return (
    <>
      <MoreMenu>
        <DropdownMenuItem onClick={() => setIsAsking(true)}>{label}</DropdownMenuItem>
      </MoreMenu>
      {isAsking && (
        <AskForChangeSheet {...asked} onClose={() => setIsAsking(false)} title={label} />
      )}
    </>
  );
}
