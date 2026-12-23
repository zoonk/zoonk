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
  BookOpenCheckIcon,
  EllipsisIcon,
  EraserIcon,
  ImageIcon,
  MessageCircleIcon,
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
  onAnswers,
  onDelete,
  onDown,
  onPicture,
  onSource,
  onTakeIconOff,
  onTakeOff,
  onUp,
}: {
  hasPicture: boolean;
  /** A line the screen could open with and doesn't. */
  missingLine: "context" | "title" | null;
  onAddLine: () => void;
  /** Opens what the buddy says on this screen. */
  onAnswers: () => void;
  /** What the screen says first, or its place. */
  name: string;
  onDelete: () => void;
  onDown?: () => void;
  /** Left out for a screen that can't show one. */
  onPicture?: () => void;
  onSource: () => void;
  /** Left out without one. Icons come from our own library, so one is only taken off. */
  onTakeIconOff?: () => void;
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
      <DropdownMenuContent align="end" className="w-56">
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
        <DropdownMenuItem onClick={onAnswers}>
          <MessageCircleIcon aria-hidden="true" />
          {t({
            description:
              "Opens what the buddy, the character people ask for help in a lesson, answers on a screen.",
            message: "What the buddy says",
          })}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onSource}>
          <BookOpenCheckIcon aria-hidden="true" />
          {t({
            description: "Picks the company's own document a lesson's screen comes from.",
            message: "Where it’s from",
          })}
        </DropdownMenuItem>
        {onTakeIconOff && (
          <DropdownMenuItem onClick={onTakeIconOff}>
            <EraserIcon aria-hidden="true" />
            {t({
              description: "Takes the small drawing beside a screen's text off.",
              message: "Take the icon off",
            })}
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
