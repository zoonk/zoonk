"use client";

import { Button } from "@zoonk/ui/components/button";
import { Volume2 } from "lucide-react";
import { useExtracted } from "next-intl";
import { type InstrumentStatus } from "../_utils/use-instrument";

export function ActivitySoundButton({
  children,
  disabled,
  onPlay,
}: {
  children: React.ReactNode;
  disabled?: boolean;
  onPlay: () => void;
}) {
  return (
    <Button
      className="min-h-control h-auto min-w-0 justify-start py-1 text-start whitespace-normal"
      disabled={disabled}
      onClick={onPlay}
      size="lg"
      type="button"
      variant="outline"
    >
      <Volume2 aria-hidden="true" data-icon="inline-start" />
      {children}
    </Button>
  );
}

export function ActivitySoundNote({ status }: { status: InstrumentStatus }) {
  const t = useExtracted();

  if (status !== "unavailable") {
    return null;
  }

  return (
    <p className="text-muted-foreground text-sm" role="status">
      {t("The sound couldn’t load. You can still see every note.")}
    </p>
  );
}
