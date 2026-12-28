"use client";

import { useExtracted } from "next-intl";

/** Why somebody wasn’t given a class, in words. */
export function useTeacherWhy(): Partial<Record<string, string>> {
  const t = useExtracted();
  return { notYourself: t("Someone else has to make you this class’s teacher.") };
}
