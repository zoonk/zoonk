"use client";

import { useExtracted } from "next-intl";

export function useNoticeTitle(lastNotice: boolean): string {
  const t = useExtracted();

  return lastNotice
    ? t("Reading the last edition’s official documents")
    : t("Reading the exam’s official documents");
}

export type PlanNotice = { lastNotice: boolean };
