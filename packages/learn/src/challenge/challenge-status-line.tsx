"use client";

import { LineMarker } from "@zoonk/ui/components/line-marker";
import { CalendarClockIcon, LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useChallengeScreen } from "./challenge-context";

export function StatusLine({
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

export function WaitingLine() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const empty = challenge.questions === 0 && !challenge.call && !challenge.mock;

  return empty ? (
    <StatusLine icon={<CalendarClockIcon className="size-4" />}>
      {t("This challenge isn't ready yet.")}
    </StatusLine>
  ) : (
    <OpensLine />
  );
}
