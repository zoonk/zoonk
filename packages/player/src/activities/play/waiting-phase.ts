import { type PlayScoreStep } from "@zoonk/core/library/instruments/play-score-contract";
import { type ListenerEvent } from "../../listening/listener";
import { isMatch, targetOf } from "./heard-match";
import { type PlayContext, type PlayPhase } from "./play-context";
import { findHint } from "./play-help";
import { stepMidis } from "./play-sequence";
import { createQuietWait } from "./quiet-wait";

/** What still rings, or a hand on its way, isn't a try at the new step. */
const SETTLE_MS = 600;

/** A step that waits to be played. A miss is never shown: enough of them bring help, then let it pass. */
export function createWaitingPhase({
  context,
  notBefore,
  onDone,
  onPause,
  step,
}: {
  context: PlayContext;
  /** Set when the last step asked for this same sound: one that began before this is still that one. */
  notBefore: number;
  /** `helped`: only help got through it. */
  onDone: (outcome: "heard" | "helped") => void;
  onPause: () => void;
  step: PlayScoreStep;
}): PlayPhase {
  const { limits } = context;
  const { transpose } = context.read();
  const missing: number[][] = [];
  const midis = stepMidis(step, transpose ?? 0);
  let tries = 0;

  context.listenFor(targetOf(step, transpose));
  context.set({ step: context.marks().length });

  // A singer has no key to press, so each note is sung after the app plays it.
  if (context.score.instrument.drawing.kind === "height") {
    context.show(midis);
  }

  const since = context.read().isSounding ? context.soundsUntil() : context.now();
  const quiet = createQuietWait({ help: limits.help, since });

  function outcomeOf(event: ListenerEvent): "heard" | "helped" | null {
    if (event.kind === "start" || event.at < notBefore) {
      return null;
    }

    if (isMatch(event, limits)) {
      return "heard";
    }

    if (event.at - since < SETTLE_MS) {
      return null;
    }

    tries += 1;
    missing.push(event.kind === "chord" ? event.missing : []);
    return tries >= limits.help.passAfterTries ? "helped" : null;
  }

  return {
    hear({ events }) {
      for (const event of events) {
        quiet.heard(event.at);
        const outcome = outcomeOf(event);

        if (outcome) {
          onDone(outcome);
          return;
        }
      }

      if (tries >= limits.help.hintAfterTries) {
        const hint = findHint({ missing, step });

        if (hint.midi !== context.read().hint?.midi) {
          context.set({ hint });
        }
      }
    },

    tick(at) {
      const asks = quiet.next(at);

      if (asks === "pause") {
        onPause();
      } else if (asks === "show") {
        context.show(midis);
      }
    },
  };
}
