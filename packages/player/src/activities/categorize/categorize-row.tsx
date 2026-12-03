"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { SpokenMath } from "@zoonk/learn/rich-text/spoken-math";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowRightIcon, Check, ChevronsUpDown, X } from "lucide-react";
import { useExtracted } from "next-intl";
import { useActivityDraggable } from "../_components/activity-drag-drop";
import { rowDragId } from "./categorize-drag-ids";

type Group = { id: string; label: string };

const ROW_CLASS = "flex min-h-11 w-full items-start gap-2.5 px-3 py-2.5 text-left text-sm";

function CategorizeCardText({
  rightGroup,
  showGroup = false,
  text,
  verdict,
}: {
  rightGroup: string;
  showGroup?: boolean;
  text: string;
  verdict?: string;
}) {
  return (
    <span className="min-w-0 flex-1">
      <LessonRichText text={text} />
      {verdict && <span className="sr-only">{verdict}</span>}
      <span
        aria-hidden="true"
        className={cn(
          "text-success-text mt-1 flex items-start gap-1.5 text-xs",
          !showGroup && "invisible",
        )}
        data-slot="categorize-correction"
      >
        <ArrowRightIcon className="mt-0.5 size-3 shrink-0" />
        <span className="min-w-0">
          <LessonRichText text={rightGroup} />
        </span>
      </span>
    </span>
  );
}

function CategorizeMoveMenu({
  onMove,
  otherGroups,
}: {
  onMove: (groupId: string) => void;
  otherGroups: readonly Group[];
}) {
  const t = useExtracted();

  return (
    <DropdownMenuContent align="end" className="w-auto">
      <DropdownMenuGroup>
        <DropdownMenuLabel>
          {t({
            description: "Title of the menu that moves a sorted card to another group.",
            message: "Move to",
          })}
        </DropdownMenuLabel>

        {otherGroups.map((group) => (
          <DropdownMenuItem key={group.id} onClick={() => onMove(group.id)}>
            <span className="min-w-0">
              <SpokenMath>
                <LessonRichText text={group.label} />
              </SpokenMath>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
    </DropdownMenuContent>
  );
}

export function CategorizeMoveRow({
  groupId,
  id,
  itemId,
  onMove,
  otherGroups,
  rightGroup,
  text,
}: {
  groupId: string;
  id: string;
  itemId: string;
  onMove: (groupId: string) => void;
  otherGroups: readonly Group[];
  rightGroup: string;
  text: string;
}) {
  const { dragProps, isClickAfterDrag, isDragging } = useActivityDraggable({
    from: groupId,
    id: rowDragId(itemId),
  });

  return (
    // The menu holds the row rather than sitting inside it: presses on its portaled items bubble to their React parents, and the row's drag listeners must not get them.
    <DropdownMenu>
      <li
        {...dragProps}
        className={cn(
          "first:*:rounded-t-lg last:*:rounded-b-lg",
          isDragging &&
            "bg-background ring-input relative z-10 rounded-lg border-transparent shadow-lg ring-1 ring-inset",
        )}
      >
        {/* Base UI opens a menu on press; the row opens it on click, so a press that moves can lift the row. */}
        <DropdownMenuTrigger
          className={cn(
            ROW_CLASS,
            "focus-visible:outline-ring/50 cursor-grab touch-manipulation outline-none select-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-solid active:cursor-grabbing",
            !isDragging && "hover:bg-muted/60",
          )}
          id={id}
          onClick={(event) => {
            if (isClickAfterDrag()) {
              event.preventBaseUIHandler();
            }
          }}
          onMouseDown={(event) => event.preventBaseUIHandler()}
          onPointerDown={(event) => event.preventBaseUIHandler()}
        >
          <SpokenMath>
            <CategorizeCardText rightGroup={rightGroup} text={text} />
          </SpokenMath>

          <ChevronsUpDown
            aria-hidden="true"
            className="text-muted-foreground mt-0.5 size-4 shrink-0"
          />
        </DropdownMenuTrigger>
      </li>

      <CategorizeMoveMenu onMove={onMove} otherGroups={otherGroups} />
    </DropdownMenu>
  );
}

export function CategorizeResultRow({
  isRight,
  rightGroup,
  text,
}: {
  isRight: boolean;
  rightGroup: string;
  text: string;
}) {
  const t = useExtracted();
  const spoken = useSpokenText();

  const verdict = isRight
    ? t({
        description:
          "Read by screen readers right after a checked card's text, so it starts with the separator.",
        message: ", right group",
      })
    : t({
        description:
          "Read by screen readers right after a checked card's text, so it starts with the separator. {group} is the group this card should be sorted into.",
        message: ", belongs in {group}",
        values: { group: spoken.inline(rightGroup) },
      });

  return (
    <li className="first:*:rounded-t-lg last:*:rounded-b-lg">
      <p
        className={cn(
          ROW_CLASS,
          isRight ? "bg-success/9" : "bg-destructive/9 in-data-arrives:animate-dip",
        )}
      >
        <CategorizeCardText
          rightGroup={rightGroup}
          showGroup={!isRight}
          text={text}
          verdict={verdict}
        />

        {isRight ? (
          <Check
            aria-hidden="true"
            className="text-success-text in-data-arrives:animate-draw mt-0.5 size-4 shrink-0 [--draw-from:-24]"
          />
        ) : (
          <X
            aria-hidden="true"
            className="text-destructive-text in-data-arrives:animate-draw mt-0.5 size-4 shrink-0"
          />
        )}
      </p>
    </li>
  );
}
