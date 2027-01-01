"use client";

import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@zoonk/ui/components/dropdown-menu";
import { ListMinusIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChangeMenu, MoveItems, type Moves } from "./change-menu";

/** What can be done to a lesson of a course: name it, move it, or have it go. */
export function LessonItems({
  isElsewhere,
  label,
  moves,
  onMoveTo,
  onRemove,
  onRename,
  others,
}: {
  isElsewhere: boolean;
  label: string;
  moves: Moves;
  onMoveTo: (chapterId: string) => void;
  onRemove: () => void;
  /** Left out while its draft names it, which only its maker changes. */
  onRename?: () => void;
  /** The course's other chapters, by their names. */
  others: readonly { id: string; title: string }[];
}) {
  const t = useExtracted();

  return (
    <ChangeMenu label={label}>
      {onRename && (
        <DropdownMenuItem aria-haspopup="dialog" onClick={onRename}>
          <PencilIcon aria-hidden="true" />
          {t("Rename")}
        </DropdownMenuItem>
      )}
      <MoveItems {...moves} />
      {others.length > 0 && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              {t({
                description:
                  "In a lesson's menu on a course, over the names of the course's other chapters. Pressing one moves the lesson there.",
                message: "Move to",
              })}
            </DropdownMenuLabel>
            {others.map(({ id, title }) => (
              <DropdownMenuItem key={id} onClick={() => onMoveTo(id)}>
                {title}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={onRemove}>
        {isElsewhere ? <ListMinusIcon aria-hidden="true" /> : <Trash2Icon aria-hidden="true" />}
        {isElsewhere
          ? t({
              description:
                "In a lesson's menu on a course: it leaves this course and stays where else it is.",
              message: "Take out of this course",
            })
          : t("Delete")}
      </DropdownMenuItem>
    </ChangeMenu>
  );
}
