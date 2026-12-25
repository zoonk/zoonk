"use client";

import { MicIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ListRowIconLink } from "../../_components/list-group";

export function SpeakingPracticeRow({ href }: { href: string }) {
  const t = useExtracted();

  return <ListRowIconLink href={href} icon={<MicIcon />} title={t("Speaking")} />;
}
