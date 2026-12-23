"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  EllipsisIcon,
  EraserIcon,
  ImageIcon,
  PilcrowIcon,
  Trash2Icon,
} from "lucide-react";
import { useExtracted } from "next-intl";

/** What can be done with a whole screen. */
export function ScreenMenu({
  hasPicture,
  missingLine,
  name,
  onAddLine,
  onDelete,
  onDown,
  onPicture,
  onTakeOff,
  onUp,
}: {
  hasPicture: boolean;
  /** A line the screen could open with and doesn't. */
  missingLine: "context" | "title" | null;
  onAddLine: () => void;
  /** What the screen says first, or its place. */
  name: string;
  onDelete: () => void;
  onDown?: () => void;
  /** Left out for a screen that can't show one. */
  onPicture?: () => void;
  /** Takes off a chart, a map or something to play with, which only our AI makes. */
  onTakeOff?: () => void;
  onUp?: () => void;
}) {
  const t = useExtracted();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={t("Change the screen “{name}”", { name })}
            className="text-muted-foreground"
            size="icon"
            variant="ghost"
          >
            <EllipsisIcon aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-52">
        {onUp && (
          <DropdownMenuItem onClick={onUp}>
            <ArrowUpIcon aria-hidden="true" />
            {t("Move up")}
          </DropdownMenuItem>
        )}
        {onDown && (
          <DropdownMenuItem onClick={onDown}>
            <ArrowDownIcon aria-hidden="true" />
            {t("Move down")}
          </DropdownMenuItem>
        )}
        {missingLine && (
          <DropdownMenuItem onClick={onAddLine}>
            <PilcrowIcon aria-hidden="true" />
            {missingLine === "title"
              ? t("Add a title")
              : t({
                  description: "Adds what happens before a question is asked.",
                  message: "Set the scene",
                })}
          </DropdownMenuItem>
        )}
        {onPicture && (
          <DropdownMenuItem onClick={onPicture}>
            <ImageIcon aria-hidden="true" />
            {hasPicture ? t("Change the picture") : t("Add a picture")}
          </DropdownMenuItem>
        )}
        {onTakeOff && (
          <DropdownMenuItem onClick={onTakeOff}>
            <EraserIcon aria-hidden="true" />
            {t({
              description: "Takes a chart or a map off a screen.",
              message: "Take the drawing off",
            })}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onDelete}>
          <Trash2Icon aria-hidden="true" />
          {t("Delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
