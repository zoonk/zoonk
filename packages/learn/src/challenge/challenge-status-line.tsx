"use client";

import { LineMarker } from "@zoonk/ui/components/line-marker";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";

function StatusLine({
  children,
  icon,
}: {
  children: React.ReactNode;
  icon: React.ReactNode;
}) {
  return (
    <p className="text-muted-foreground flex min-h-11 items-start gap-3 py-3 text-sm">
      <LineMarker aria-hidden="true">{icon}</LineMarker>
      <span>{children}</span>
    </p>
  );
}

export function OpensLine() {
  const t = useExtracted();

  return (
    <StatusLine icon={<LockIcon className="size-4" />}>
      {t("Opens when you finish the lessons before it")}
    </StatusLine>
  );
}
