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
  compact,
  correction,
  groups,
  text,
  verdict,
}: {
  compact?: boolean;
  correction?: Group;
  groups: readonly Group[];
  text: string;
  verdict?: string;
}) {
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
      <span>
        <LessonRichText text={text} />
      </span>
      {verdict && <span className="sr-only">{verdict}</span>}
      {(!verdict || correction || !compact) && (
        <span
          aria-hidden="true"
          className="text-success-text flex min-w-0 items-start gap-1.5 text-xs"
          data-slot="categorize-correction"
        >
          <ArrowRightIcon className={cn("mt-0.5 size-3 shrink-0", !correction && "invisible")} />
          <span className="grid min-w-0 flex-1">
            {groups.map((group) => (
              <span
                className={cn(
                  "col-start-1 row-start-1 min-w-0",
                  correction !== group && "invisible",
                )}
                key={group.id}
              >
                <LessonRichText text={group.label} />
              </span>
            ))}
          </span>
        </span>
      )}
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
  groups,
  id,
  itemId,
  onMove,
  otherGroups,
  text,
}: {
  groupId: string;
  groups: readonly Group[];
  id: string;
  itemId: string;
  onMove: (groupId: string) => void;
  otherGroups: readonly Group[];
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
            <CategorizeCardText groups={groups} text={text} />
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
  compact,
  groups,
  isRight,
  rightGroupId,
  text,
}: {
  groups: readonly Group[];
  compact?: boolean;
  isRight: boolean;
  rightGroupId: string | undefined;
  text: string;
}) {
  const t = useExtracted();
  const spoken = useSpokenText();
  const correction = isRight ? undefined : groups.find((group) => group.id === rightGroupId);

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
        values: { group: spoken.inline(correction?.label ?? "") },
      });

  return (
    <li className="first:*:rounded-t-lg last:*:rounded-b-lg">
      <p
        className={cn(
          ROW_CLASS,
          compact && "min-h-0 py-1.5",
          isRight ? "bg-success/9" : "bg-destructive/9 in-data-arrives:animate-dip",
        )}
      >
        <CategorizeCardText
          compact={compact}
          correction={correction}
          groups={groups}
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
