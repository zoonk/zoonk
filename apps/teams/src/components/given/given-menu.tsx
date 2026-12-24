"use client";

import { MoreMenu } from "@/components/more-menu";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { CalendarIcon, EllipsisIcon, UndoIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** What to do about one thing somebody was given, at the end of its row. */
export function GivenMenu({
  busy,
  onDay,
  onTakeBack,
  title,
}: {
  busy: boolean;
  /** Left out for what never has a day. */
  onDay?: () => void;
  onTakeBack: () => void;
  title: string;
}) {
  const t = useExtracted();

  return (
    <MoreMenu
      busy={busy}
      className="w-56"
      label={t({
        description: "Names a menu about one thing people were given to do, such as a course.",
        message: "More about {title}",
        values: { title },
      })}
      row
    >
      {onDay && (
        <DropdownMenuItem onClick={onDay}>
          <CalendarIcon aria-hidden="true" />
          {t({
            description: "Menu item: changes the day something is for.",
            message: "Change the day",
          })}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onClick={onTakeBack} variant="destructive">
        <UndoIcon aria-hidden="true" />
        {t({
          description: "Menu item: people stop having something they were given to do.",
          message: "Take it back",
        })}
      </DropdownMenuItem>
    </MoreMenu>
  );
}

/** The menu's room in a row that has none, so what's before it lines up with the rows that do. */
export function GivenMenuSpace() {
  return (
    <span
      aria-hidden="true"
      className={buttonVariants({
        className: "invisible self-center",
        edge: "end",
        size: "icon-sm",
        variant: "ghost",
      })}
    >
      <EllipsisIcon />
    </span>
  );
}
