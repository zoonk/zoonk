"use client";

import { HistoryIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ListRowIconLink } from "../_components/list-group";

export function LessonsRow({ href }: { href: string }) {
  const t = useExtracted();

  return <ListRowIconLink href={href} icon={<HistoryIcon />} title={t("Your lessons")} />;
}
