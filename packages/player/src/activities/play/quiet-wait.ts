import { type PlayLimits } from "@zoonk/core/library/instruments/play-score-contract";

/** What a long silence asks for: the app plays the target once, and much later the set pauses. */
export function createQuietWait({ help, since }: { help: PlayLimits["help"]; since: number }) {
  let quietSince = since;
  let isShown = false;

  return {
    heard(at: number) {
      quietSince = Math.max(quietSince, at);
    },
    next(now: number): "pause" | "show" | null {
      const quietMs = now - quietSince;

      if (quietMs >= help.pauseAfterMs) {
        return "pause";
      }

      if (isShown || quietMs < help.playAfterMs) {
        return null;
      }

      isShown = true;
      return "show";
    },
  };
}
