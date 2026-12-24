"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { ArrowDownUpIcon, EllipsisIcon, NetworkIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";

/** What can be done with a course, a chapter or a lesson. */
export function PartMenu({
  isPage = false,
  label,
  onDelete,
  onMap,
  onOrder,
  onEdit,
}: {
  /** The page's own, at the end of its bar, not a row's. */
  isPage?: boolean;
  label: string;
  /** Left out where it can't go alone. */
  onDelete?: () => void;
  /** Left out until a chapter has one, which is drawn once someone asks. */
  onMap?: () => void;
  /** Left out when it holds nothing to put in order. */
  onOrder?: () => void;
  /** Left out where its words are changed in place. */
  onEdit?: () => void;
}) {
  const t = useExtracted();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={label}
            edge="end"
            size={isPage ? "icon-bar" : "icon-sm"}
            variant="ghost"
          >
            <EllipsisIcon aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-56">
        {onEdit && (
          <DropdownMenuItem onClick={onEdit}>
            <PencilIcon aria-hidden="true" />
            {t("Name and description")}
          </DropdownMenuItem>
        )}
        {onOrder && (
          <DropdownMenuItem onClick={onOrder}>
            <ArrowDownUpIcon aria-hidden="true" />
            {t("Change the order")}
          </DropdownMenuItem>
        )}
        {onMap && (
          <DropdownMenuItem onClick={onMap}>
            <NetworkIcon aria-hidden="true" />
            {t({
              description: "A drawing of a chapter's main ideas and how they connect.",
              message: "Mind map",
            })}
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
