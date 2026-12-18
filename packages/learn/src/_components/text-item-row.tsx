"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { cn } from "@zoonk/ui/lib/utils";
import { EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { LearnLink } from "../learn-link";
import { EditTextDialog } from "./edit-text-dialog";
import { ListRowTitle } from "./list-group";

type EditSheet = Pick<
  React.ComponentProps<typeof EditTextDialog>,
  "description" | "label" | "maxLength" | "title"
>;

/**
 * One of the learner's own sentences in a list, with Edit and Delete in its menu. Edit opens a
 * sheet, or goes to `editHref` where the sentence lives elsewhere.
 */
export function TextItemRow({
  editHref = null,
  leading,
  menuNote,
  muted = false,
  onDelete,
  onEdit,
  sheet,
  slot,
  text,
}: {
  editHref?: string | null;
  leading?: React.ReactNode;
  /** A line at the top of the menu, such as where the sentence came from. */
  menuNote?: React.ReactNode;
  muted?: boolean;
  onDelete: () => void;
  /** Resolves to whether the new text was saved; until then the sheet keeps it. */
  onEdit: (text: string) => Promise<boolean>;
  sheet: EditSheet;
  slot: string;
  text: string;
}) {
  const t = useExtracted();
  const [isEditing, setIsEditing] = useState(false);

  return (
    <li className="flex items-center gap-3 py-2.75" data-slot={slot}>
      {leading && (
        <span className="text-muted-foreground flex shrink-0 items-center [&_svg]:size-4">
          {leading}
        </span>
      )}

      <ListRowTitle
        className={cn(
          "text-reading min-w-0 flex-1 font-normal text-pretty",
          muted && "text-muted-foreground",
        )}
      >
        {text}
      </ListRowTitle>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t("Options for “{fact}”", { fact: text })}
              className="text-muted-foreground -my-2 shrink-0"
              edge="end"
              size="icon"
              variant="ghost"
            />
          }
        >
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-56">
          {menuNote && <p className="text-muted-foreground px-3 py-2.5 text-xs">{menuNote}</p>}
          {editHref ? (
            <DropdownMenuItem render={<LearnLink href={editHref} />}>
              <PencilIcon aria-hidden="true" />
              {t("Edit")}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem aria-haspopup="dialog" onClick={() => setIsEditing(true)}>
              <PencilIcon aria-hidden="true" />
              {t("Edit")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={onDelete} variant="destructive">
            <Trash2Icon aria-hidden="true" />
            {t("Delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {isEditing && (
        <EditTextDialog
          {...sheet}
          multiline
          onClose={() => setIsEditing(false)}
          onSave={onEdit}
          value={text}
        />
      )}
    </li>
  );
}
