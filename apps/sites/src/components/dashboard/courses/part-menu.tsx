"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { ArchiveIcon, ArrowDownUpIcon, EllipsisIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** What can be done with a course, a chapter or a lesson. */
export function PartMenu({
  label,
  onArchive,
  onOrder,
  onRename,
}: {
  label: string;
  onArchive: () => void;
  /** Left out when it holds nothing to put in order. */
  onOrder?: () => void;
  onRename: () => void;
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
        <DropdownMenuItem onClick={onRename}>
          <PencilIcon aria-hidden="true" />
          {t("Rename")}
        </DropdownMenuItem>
        {onOrder && (
          <DropdownMenuItem onClick={onOrder}>
            <ArrowDownUpIcon aria-hidden="true" />
            {t("Change the order")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onArchive}>
          <ArchiveIcon aria-hidden="true" />
          {t({ description: "Takes a course or lesson away from learners.", message: "Archive" })}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
