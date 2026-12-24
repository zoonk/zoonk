"use client";

import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";

export function DueDay({ isoDate }: { isoDate: string }) {
  const formatDate = useFormatIsoDate();
  return <time dateTime={isoDate}>{formatDate(isoDate)}</time>;
}
