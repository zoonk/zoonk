"use client";

import { type BrandAcademy } from "@zoonk/core/brands/academy/get-brand-academy";
import { PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { ArrowDownIcon, ArrowUpIcon, EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";

/** A topic's name over its courses, with what changes the topic itself. */
export function TopicHeading({
  language,
  onDown,
  onRemove,
  onRename,
  onUp,
  topic: { elsewhere, name },
}: {
  language: string;
  /** Left out for the last one, as `onUp` is for the first. */
  onDown?: () => void;
  onRemove: () => void;
  onRename: () => void;
  onUp?: () => void;
  topic: BrandAcademy["topics"][number];
}) {
  const t = useExtracted();
  const title = name ?? elsewhere ?? "";

  return (
    <PageSectionHeader className="flex-nowrap">
      <PageSectionTitle
        className={name ? undefined : "text-muted-foreground"}
        lang={name ? language : undefined}
      >
        {title}
      </PageSectionTitle>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t("Change “{title}”", { title })}
              className="-my-1.5 shrink-0"
              edge="end"
              size="icon"
              variant="ghost"
            >
              <EllipsisIcon aria-hidden="true" />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={onRename}>
            <PencilIcon aria-hidden="true" />
            {t("Rename")}
          </DropdownMenuItem>
          {(onUp || onDown) && (
            <>
              <DropdownMenuItem disabled={!onUp} onClick={onUp}>
                <ArrowUpIcon aria-hidden="true" />
                {t("Move up")}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!onDown} onClick={onDown}>
                <ArrowDownIcon aria-hidden="true" />
                {t("Move down")}
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuItem onClick={onRemove}>
            <Trash2Icon aria-hidden="true" />
            {t({ description: "Takes something off a company's page.", message: "Remove" })}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </PageSectionHeader>
  );
}
