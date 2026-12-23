import { type PlayContext, type PlayPhase } from "./play-context";
import { createQuietWait } from "./quiet-wait";

const HOLD_MS = 700;

/** Takes a set's key from the first note the learner holds, whichever is comfortable. */
export function createHummingPhase({
  context,
  onHummed,
  onPause,
}: {
  context: PlayContext;
  onHummed: () => void;
  onPause: () => void;
}): PlayPhase {
  const quiet = createQuietWait({ help: context.limits.help, since: context.now() });
  let since: number | null = null;

  context.listenFor(null);
  context.set({ stage: "humming" });

  return {
    hear({ at, midi }) {
      if (midi === null) {
        since = null;

        if (context.read().hummed > 0) {
          context.set({ hummed: 0 });
        }

        return;
      }

      quiet.heard(at);
      since ??= at;

      if (at - since >= HOLD_MS) {
        context.set({ transpose: Math.round(midi) - (context.part()?.tonicMidi ?? 0) });
        onHummed();
      } else {
        context.set({ hummed: (at - since) / HOLD_MS });
      }
    },

    tick(at) {
      if (quiet.next(at) === "pause") {
        onPause();
      }
    },
  };
}
