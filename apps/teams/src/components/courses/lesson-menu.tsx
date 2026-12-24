"use client";

import { MoreMenu } from "@/components/more-menu";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { SparklesIcon } from "lucide-react";
import { useState } from "react";
import { AskForChangeSheet, useAskLabel } from "./ask-for-change";

export function LessonMenu(
  asked: Pick<
    React.ComponentProps<typeof AskForChangeSheet>,
    "company" | "cost" | "lessonId" | "trainingId"
  >,
) {
  const label = useAskLabel();
  const [isAsking, setIsAsking] = useState(false);

  return (
    <>
      <MoreMenu>
        <DropdownMenuItem onClick={() => setIsAsking(true)}>
          <SparklesIcon aria-hidden="true" />
          {label}
        </DropdownMenuItem>
      </MoreMenu>
      {isAsking && (
        <AskForChangeSheet {...asked} onClose={() => setIsAsking(false)} title={label} />
      )}
    </>
  );
}
