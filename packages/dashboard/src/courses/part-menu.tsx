"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { ArrowDownUpIcon, EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";

/** What can be done with a course, a chapter or a lesson. */
export function PartMenu({
  label,
  onDelete,
  onOrder,
  onEdit,
}: {
  label: string;
  /** Left out where it can't go alone. */
  onDelete?: () => void;
  /** Left out when it holds nothing to put in order. */
  onOrder?: () => void;
  onEdit: () => void;
}) {
  const t = useExtracted();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button aria-label={label} className="shrink-0" size="icon" variant="ghost">
            <EllipsisIcon aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={onEdit}>
          <PencilIcon aria-hidden="true" />
          {t("Name and description")}
        </DropdownMenuItem>
        {onOrder && (
          <DropdownMenuItem onClick={onOrder}>
            <ArrowDownUpIcon aria-hidden="true" />
            {t("Change the order")}
          </DropdownMenuItem>
        )}
        {onDelete && (
          <DropdownMenuItem onClick={onDelete}>
            <Trash2Icon aria-hidden="true" />
            {t("Delete")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
