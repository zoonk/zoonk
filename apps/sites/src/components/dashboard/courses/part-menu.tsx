"use client";

import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { ArrowDownUpIcon, NetworkIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChangeMenu } from "./change-menu";

export function PartMenu({
  isPage = false,
  label,
  onDelete,
  onMap,
  onOrder,
  onEdit,
}: {
  /** On the page a part has a name alone. */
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
    <ChangeMenu isPage={isPage} label={label}>
      {onEdit && (
        <DropdownMenuItem aria-haspopup="dialog" onClick={onEdit}>
          <PencilIcon aria-hidden="true" />
          {isPage ? t("Rename") : t("Name and description")}
        </DropdownMenuItem>
      )}
      {onOrder && (
        <DropdownMenuItem aria-haspopup="dialog" onClick={onOrder}>
          <ArrowDownUpIcon aria-hidden="true" />
          {t("Change the order")}
        </DropdownMenuItem>
      )}
      {onMap && (
        <DropdownMenuItem aria-haspopup="dialog" onClick={onMap}>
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
    </ChangeMenu>
  );
}
