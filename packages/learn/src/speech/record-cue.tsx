import { useMeasuredWidth } from "@zoonk/ui/hooks/use-measured-width";
import { SPEECH_LEVEL } from "@zoonk/ui/lib/microphone-level";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef } from "react";

const BAR_WIDTH = 4;
const BAR_GAP = 4;
const ROW_HEIGHT = 24;
const SAMPLE_MS = 80;
const NOISE_LEVEL = 0.005;
const LOUD_LEVEL = 0.15;

type CueStatus = "acquiring" | "denied" | "idle" | "recording";

/** Bars grow with the square root of the level, so a soft voice still shows. */
function toBarHeight(level: number): number {
  const share = Math.min(1, Math.sqrt(Math.max(0, level - NOISE_LEVEL) / LOUD_LEVEL));
  return BAR_WIDTH + share * (ROW_HEIGHT - BAR_WIDTH);
}

function drawBar(bar: Element | undefined, level: number) {
  const height = toBarHeight(level);
  bar?.setAttribute("height", String(height));
  bar?.setAttribute("y", String((ROW_HEIGHT - height) / 2));
}

function useLevelBars({
  count,
  live,
  readLevel,
}: {
  count: number;
  live: boolean;
  readLevel: () => number;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const sample = useEffectEvent(readLevel);

  useEffect(() => {
    const track = ref.current;

    if (!live || !track) {
      return;
    }

    const bars = track.children;
    const still = globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const levels = Array.from<number>({ length: count }).fill(0);

    // With reduced motion the bars hold still and only darken while a voice is heard.
    const timer = globalThis.setInterval(() => {
      const level = sample();

      if (still) {
        track.style.opacity = level >= SPEECH_LEVEL ? "1" : "0.4";
        return;
      }

      levels.shift();
      levels.push(level);
      levels.forEach((value, index) => drawBar(bars[index], value));
    }, SAMPLE_MS);

    return () => {
      globalThis.clearInterval(timer);
      track.style.opacity = "";
      [...bars].forEach((bar) => drawBar(bar, 0));
    };
  }, [count, live]);

  return ref;
}

function LevelTrack({ live, readLevel }: { live: boolean; readLevel: () => number }) {
  const { ref: frame, width } = useMeasuredWidth<HTMLDivElement>(0);
  const count = Math.max(0, Math.floor((width + BAR_GAP) / (BAR_WIDTH + BAR_GAP)));
  const bars = useLevelBars({ count, live, readLevel });
  const start = width - (count * (BAR_WIDTH + BAR_GAP) - BAR_GAP);

  return (
    <div className="h-6 min-w-0 flex-1" ref={frame}>
      <svg
        className={cn(
          "block h-6 w-full transition-colors",
          live ? "text-foreground" : "text-border",
        )}
        ref={bars}
      >
        {Array.from({ length: count }, (_, index) => (
          <rect
            fill="currentColor"
            height={BAR_WIDTH}
            key={index}
            rx={BAR_WIDTH / 2}
            width={BAR_WIDTH}
            x={start + index * (BAR_WIDTH + BAR_GAP)}
            y={(ROW_HEIGHT - BAR_WIDTH) / 2}
          />
        ))}
      </svg>
    </div>
  );
}

// Screen reader speech during recording would be captured in the take.
export function RecordCue({
  checking = false,
  prompt,
  recorder,
}: {
  checking?: boolean;
  /** Replaces the line shown before recording; null shows none, as when a note above Record says what to do. */
  prompt?: string | null;
  recorder: { readLevel: () => number; status: CueStatus };
}) {
  const t = useExtracted();
  const { readLevel, status } = recorder;
  const busy = status === "acquiring" || status === "recording";

  return (
    <div
      aria-hidden="true"
      className="grid min-h-6 w-full grid-cols-1 items-center text-sm *:col-start-1 *:row-start-1"
      data-slot="record-cue"
    >
      {busy && (
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              "max-w-full wrap-anywhere transition-colors",
              status === "recording" ? "text-foreground font-medium" : "text-muted-foreground",
            )}
          >
            {status === "recording"
              ? t({
                  description:
                    "Shown the moment the microphone is on: an instruction to start talking now, not a button.",
                  message: "Speak now",
                })
              : t("Getting ready…")}
          </span>
          <LevelTrack live={status === "recording"} readLevel={readLevel} />
        </div>
      )}

      {prompt !== null && (
        <p className={cn("text-muted-foreground wrap-anywhere", (busy || checking) && "invisible")}>
          {prompt ??
            t({
              description:
                "Before recording. “Speak now” must match the cue shown when the microphone is on.",
              message: "Say it when “Speak now” appears",
            })}
        </p>
      )}
    </div>
  );
}
