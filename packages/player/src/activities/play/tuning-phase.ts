import { type PlayContext, type PlayPhase } from "./play-context";
import { createQuietWait } from "./quiet-wait";
import { createTuning, isTuned } from "./tuning";

export function createTuningPhase({
  context,
  onPause,
  onTuned,
  strings,
}: {
  context: PlayContext;
  onPause: () => void;
  onTuned: () => void;
  strings: readonly number[];
}): PlayPhase {
  const { help, inTuneCents } = context.limits;
  const since = context.now();
  const tuning = createTuning({ inTuneCents, now: since, strings });
  let quiet = createQuietWait({ help, since });

  context.listenFor(null);
  context.set({ stage: "tuning", tuning: tuning.view() });

  return {
    hear({ at, midi }) {
      const before = tuning.view();
      const view = tuning.read(midi, at);

      if (midi !== null) {
        quiet.heard(at);
      }

      if (view === before) {
        return;
      }

      if (view.current !== before.current) {
        quiet = createQuietWait({ help, since: at });
      }

      context.set({ tuning: view });

      if (isTuned(view)) {
        onTuned();
      }
    },

    tick(at) {
      const asks = quiet.next(at);

      if (asks === "pause") {
        onPause();
      } else if (asks === "show") {
        context.show([strings[tuning.view().current] ?? 0]);
      }
    },
  };
}
