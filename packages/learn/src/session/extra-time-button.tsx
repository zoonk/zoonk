"use client";

import { Button } from "@zoonk/ui/components/button";
import { NetworkIcon, PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChangeSaveError } from "../_components/save-error";
import { useSessionAction } from "./use-session-action";

const SIZE_CLASS = {
  /** A page's second action: a full 44 px button on a phone. */
  page: "max-sm:h-11 max-sm:w-full max-sm:rounded-lg max-sm:text-sm sm:self-start",
  small: "self-start",
} as const;

/** On the eve of an exam, more study after the day's list is a review of mind maps. */
export function useMoreMapsLabel() {
  const t = useExtracted();

  return (count: number): string =>
    t({
      description:
        "A button after the day's study, the day before an exam: it opens that many mind maps to review.",
      message: "{count, plural, one {Review # mind map} other {Review # mind maps}}",
      values: { count },
    });
}

/**
 * More study after the day's list, on Today and on the day's summary. Core offers it only while
 * something is left to practice or learn, so a failure here is a connection problem worth retrying.
 */
export function ExtraTimeButton({
  action,
  label,
  maps = null,
  minutes,
  size = "small",
}: {
  action: () => Promise<boolean>;
  label?: string;
  /** The maps a review of mind maps holds, when that's what the offer is. */
  maps?: number | null;
  minutes: number;
  size?: keyof typeof SIZE_CLASS;
}) {
  const t = useExtracted();
  const moreMapsLabel = useMoreMapsLabel();
  const { failed, isPending, run } = useSessionAction({ action });
  const Icon = maps ? NetworkIcon : PlayIcon;

  return (
    <>
      <Button
        busy={isPending}
        className={SIZE_CLASS[size]}
        icon={<Icon aria-hidden="true" />}
        size="sm"
        onClick={run}
        variant="outline"
      >
        {maps
          ? moreMapsLabel(maps)
          : (label ?? t("Practice {minutes} more min", { minutes: String(minutes) }))}
      </Button>

      {failed && <ChangeSaveError />}
    </>
  );
}
