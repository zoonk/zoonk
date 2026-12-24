"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { EllipsisIcon } from "lucide-react";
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
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t({
                description:
                  "[other-options] A menu or section of other options and links, like an app’s “More” menu.",
                message: "More",
              })}
              edge="end"
              icon={<EllipsisIcon aria-hidden="true" />}
              size="icon-bar"
              variant="ghost"
            />
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setIsAsking(true)}>{label}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {isAsking && (
        <AskForChangeSheet {...asked} onClose={() => setIsAsking(false)} title={label} />
      )}
    </>
  );
}
