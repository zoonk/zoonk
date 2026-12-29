"use client";

import { type BrandAcademy } from "@zoonk/core/brands/academy/get-brand-academy";
import { PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChangeMenu, MoveItems, type Moves } from "./change-menu";

/** A topic's name over its courses, with what changes the topic itself. */
export function TopicHeading({
  language,
  onDown,
  onRemove,
  onRename,
  onUp,
  topic: { elsewhere, name },
}: Moves & {
  language: string;
  onRemove: () => void;
  onRename: () => void;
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
      <ChangeMenu className="-my-1.5" label={t("Change “{title}”", { title })}>
        <DropdownMenuItem aria-haspopup="dialog" onClick={onRename}>
          <PencilIcon aria-hidden="true" />
          {t("Rename")}
        </DropdownMenuItem>
        <MoveItems onDown={onDown} onUp={onUp} />
        <DropdownMenuItem onClick={onRemove}>
          <Trash2Icon aria-hidden="true" />
          {t({
            description: "[company-content] Takes something off a company's page.",
            id: "removeCompanyContent",
            message: "Remove",
          })}
        </DropdownMenuItem>
      </ChangeMenu>
    </PageSectionHeader>
  );
}
