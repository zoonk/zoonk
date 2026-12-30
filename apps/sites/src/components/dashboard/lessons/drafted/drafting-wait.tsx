"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ProgressIndicator, ProgressRoot, ProgressTrack } from "@zoonk/ui/components/progress";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";
import { type Drafting } from "./use-drafting";

const WHOLE = 100;
const NO_STILLS: readonly string[] = [];

/** What's happening to what they sent, and each picture of their lesson as it's taken. */
export function DraftingWait({
  address,
  state,
  stills = NO_STILLS,
  video,
}: {
  /** The help page being read. */
  address?: string;
  state: Exclude<Drafting, { phase: "failed" | "idle" }>;
  stills?: readonly string[];
  /** What they filmed, on this device. */
  video?: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  const names = {
    cutting: t("Taking the pictures"),
    looking: t({
      description: "While a device goes through the video someone chose.",
      message: "Going through your video",
    }),
    reading: t({
      description: "While our AI looks for the steps in a recording or a help page.",
      message: "Finding the steps",
    }),
  };

  return (
    <div className="flex flex-col gap-5">
      {video && stills.length === 0 && (
        <video
          aria-hidden="true"
          autoPlay
          className="bg-muted/40 mx-auto max-h-[50dvh] max-w-full rounded-xl border"
          loop
          muted
          playsInline
          src={video}
        />
      )}
      {stills.length > 0 && (
        <ul aria-hidden="true" className="flex flex-wrap gap-2">
          {stills.map((url) => (
            <li key={url}>
              {/* oxlint-disable-next-line nextjs/no-img-element -- A picture this browser just made has nothing to optimize. */}
              <img alt="" className="bg-muted/40 h-16 rounded-lg border" src={url} />
            </li>
          ))}
        </ul>
      )}
      <div aria-live="polite" className="flex flex-col gap-2">
        <span className="flex items-center gap-2 text-sm font-medium">
          {state.phase === "reading" && <Spinner aria-hidden="true" className="size-4" />}
          {names[state.phase]}
        </span>
        {address && <span className="text-muted-foreground text-sm break-all">{address}</span>}
        {state.phase !== "reading" && (
          <ProgressRoot
            aria-label={names[state.phase]}
            locale={locale}
            value={
              state.phase === "looking"
                ? state.share * WHOLE
                : (stills.length / Math.max(1, state.total)) * WHOLE
            }
          >
            <ProgressTrack className="h-1.5">
              <ProgressIndicator />
            </ProgressTrack>
          </ProgressRoot>
        )}
      </div>
    </div>
  );
}
