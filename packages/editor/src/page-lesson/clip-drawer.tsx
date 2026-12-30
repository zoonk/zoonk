"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from "@zoonk/ui/components/slider";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useCallback, useRef, useState, useTransition } from "react";
import { type CutClip, MAX_CLIP_SECONDS, cutClip } from "./cut-clip";

const STEP = 0.1;
const LEAST_SECONDS = 1;

type Range = { end: number; start: number };

/** The end someone moved stays put, and the other follows so the clip is never too long. */
function toRange([start, end]: readonly number[], was: Range): Range {
  const next = { end: end ?? was.end, start: start ?? was.start };

  if (next.end - next.start <= MAX_CLIP_SECONDS) {
    return next;
  }

  return next.start === was.start
    ? { end: next.end, start: next.end - MAX_CLIP_SECONDS }
    : { end: next.start + MAX_CLIP_SECONDS, start: next.start };
}

function MomentSlider({
  duration,
  onChange,
  range,
}: {
  duration: number;
  onChange: (range: Range) => void;
  range: Range;
}) {
  const t = useExtracted();

  const names = [
    t({ description: "Where a video clip starts.", message: "Start of the clip" }),
    t({ description: "Where a video clip ends.", message: "End of the clip" }),
  ];

  return (
    <Slider
      max={duration}
      min={0}
      minStepsBetweenValues={LEAST_SECONDS / STEP}
      onValueChange={(value) => {
        if (Array.isArray(value)) {
          onChange(toRange(value, range));
        }
      }}
      step={STEP}
      value={[range.start, range.end]}
    >
      <SliderControl>
        <SliderTrack>
          <SliderIndicator />
          {names.map((name, index) => (
            <SliderThumb getAriaLabel={() => name} index={index} key={name} />
          ))}
        </SliderTrack>
      </SliderControl>
    </Slider>
  );
}

/** Picks the few seconds of a video that show the step. The rest of it stays on this device. */
export function ClipDrawer({
  file,
  onClose,
  onCut,
}: {
  file: File;
  onClose: () => void;
  onCut: (cut: CutClip) => void;
}) {
  const t = useExtracted();
  const video = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [range, setRange] = useState<Range>({ end: MAX_CLIP_SECONDS, start: 0 });
  const [cutting, startCutting] = useTransition();

  // The drawer draws the video after this does, and may take it away and bring it back.
  const show = useCallback(
    (element: HTMLVideoElement) => {
      const url = URL.createObjectURL(file);
      element.src = url;
      video.current = element;

      return () => {
        URL.revokeObjectURL(url);
        video.current = null;
      };
    },
    [file],
  );

  const refuse = () =>
    showErrorToast(t("This browser can’t cut that video. Try another one, or a screenshot."));

  /** Plays the part that's picked, over and over. */
  function loop() {
    const element = video.current;

    if (element && (element.currentTime >= range.end || element.currentTime < range.start - STEP)) {
      element.currentTime = range.start;
    }
  }

  const seconds = Math.round((range.end - range.start) * 10) / 10;

  function use() {
    startCutting(async () => {
      const { data } = await safeAsync(() =>
        // The end shows what the step did, so that's the picture that stands for it.
        cutClip({ ...range, file, stillAt: Math.max(range.start, range.end - STEP) }),
      );

      if (data) {
        onCut(data);
      } else {
        refuse();
      }
    });
  }

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Pick the moment")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-4 pt-2">
          <video
            autoPlay
            className="bg-muted/40 mx-auto max-h-[45dvh] max-w-full rounded-xl border"
            loop
            muted
            onError={() => {
              refuse();
              onClose();
            }}
            onLoadedMetadata={(event) => {
              const { duration: length } = event.currentTarget;
              setDuration(length);
              setRange({ end: Math.min(length, MAX_CLIP_SECONDS), start: 0 });
            }}
            onTimeUpdate={loop}
            playsInline
            ref={show}
          />
          {duration !== null && (
            <div className="flex items-center gap-4">
              <MomentSlider
                duration={duration}
                onChange={(next) => {
                  setRange(next);

                  if (video.current) {
                    video.current.currentTime = next.start;
                  }
                }}
                range={range}
              />
              <span className="text-muted-foreground w-12 shrink-0 text-end font-mono text-xs tabular-nums">
                {t({
                  description: "How long a clip is, in seconds, such as “6.5 s”.",
                  message: "{seconds, number} s",
                  values: { seconds },
                })}
              </span>
            </div>
          )}
        </DrawerContent>
        <DrawerFooter>
          <EnterButton busy={cutting} disabled={duration === null} onClick={use} size="lg">
            {t("Use this part")}
          </EnterButton>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
