"use client";

import { type DocumentUse } from "@zoonk/core/brands/documents/contract";
import { type DocumentSummary } from "@zoonk/core/brands/documents/list-brand-documents";
import {
  BriefcaseIcon,
  FileTextIcon,
  GitBranchIcon,
  GlobeIcon,
  type LucideIcon,
  UsersIcon,
  WrenchIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

export const ORIGIN_ICONS: Record<DocumentSummary["origin"], LucideIcon> = {
  github: GitBranchIcon,
  site: GlobeIcon,
  upload: FileTextIcon,
};

/** Who each kind of document is for, in the order they're offered. */
export function useDocumentUses(): {
  icon: LucideIcon;
  label: string;
  who: string;
  value: DocumentUse;
}[] {
  const t = useExtracted();

  return [
    { icon: WrenchIcon, label: t("Product help"), value: "product", who: t("For customers") },
    {
      icon: BriefcaseIcon,
      label: t("How we work"),
      value: "culture",
      who: t("For applicants across all jobs"),
    },
    { icon: UsersIcon, label: t("Team only"), value: "team", who: t("Private courses") },
  ];
}

/** How much of it there is to read, said whole when we read only part. */
export function usePageCount({
  pages,
  pagesFound,
}: Pick<DocumentSummary, "pages" | "pagesFound">): string | null {
  const t = useExtracted();

  if (pages === null) {
    return null;
  }

  return pagesFound
    ? t("{pages, number} of {found, number} pages", { found: pagesFound, pages })
    : t("{count, plural, one {# page} other {# pages}}", { count: pages });
}
