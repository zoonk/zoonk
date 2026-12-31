"use client";

import { BRAND_PRICES } from "@zoonk/brand-prices/amounts";
import { RECORDING_LIMITS } from "@zoonk/core/brands/draft-asks/contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { useDraftPrice } from "./draft-price";
import { DraftingProblemLine } from "./drafting-problem";
import { DraftingWait } from "./drafting-wait";
import { PickRecording } from "./pick-recording";
import { type DraftPlace, useDrafting } from "./use-drafting";

/** Turns one recording of a task into a draft with its own pictures. */
export function FilmIt({ isFree, place }: { isFree: boolean; place: DraftPlace }) {
  const t = useExtracted();
  const price = useDraftPrice({ cents: BRAND_PRICES.draftFromRecordingAi, isFree });
  const { reset, sendRecording, state, stills } = useDrafting();
  const [file, setFile] = useState<File | null>(null);
  const [isTooLong, setIsTooLong] = useState(false);
  const url = useMemo(() => (file ? URL.createObjectURL(file) : undefined), [file]);

  useEffect(
    () => () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    },
    [url],
  );

  function pick(picked: File | null) {
    reset();
    setIsTooLong(false);
    setFile(picked);
  }

  if (!file) {
    return <PickRecording onFile={pick} />;
  }

  if (state.phase !== "idle" && state.phase !== "failed") {
    return <DraftingWait state={state} stills={stills} video={url} />;
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        <video
          autoPlay
          className="bg-muted/40 mx-auto max-h-[55dvh] max-w-full rounded-xl border"
          controls
          loop
          muted
          onLoadedMetadata={({ currentTarget: { duration } }) =>
            // A recording this browser just made says how long it is only once it's played.
            setIsTooLong(Number.isFinite(duration) && duration > RECORDING_LIMITS.seconds)
          }
          playsInline
          src={url}
        />
        {state.phase === "failed" && (
          <DraftingProblemLine from="recording" problem={state.problem} />
        )}
        {isTooLong && state.phase === "idle" && (
          <DraftingProblemLine from="recording" problem="tooLong" />
        )}
        <p className="text-muted-foreground text-sm">
          {t(
            "The full video stays on this device. We get pictures and short silent clips from it.",
          )}
        </p>
      </div>
      <BottomBar>
        <BottomBarActions>
          <Button onClick={() => pick(null)} variant="outline">
            {t("Another video")}
          </Button>
          <EnterButton disabled={isTooLong} onClick={() => sendRecording(file, place)}>
            {t({
              description:
                "Has our AI make the draft of a lesson. {price} is an estimate, such as “About $0.10”, or “Free”.",
              message: "Make a draft · {price}",
              values: { price },
            })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
