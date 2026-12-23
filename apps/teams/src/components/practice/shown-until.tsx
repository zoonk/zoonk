"use client";

import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { useExtracted } from "next-intl";

export function ShownUntil({ name, until }: { name: string; until: Date }) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  return t("{name} can read this until {date}", { date: formatDate(until, "sentence"), name });
}
