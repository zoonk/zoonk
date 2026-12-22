import { isKeyboardMelody } from "@zoonk/core/library/activities/templates/_utils/music";
import {
  type ActivityRendererMap,
  defineActivityRenderer,
} from "./_utils/define-activity-renderer";
import { notationEngine } from "./notation-player/notation-engine";

export const musicRenderers: ActivityRendererMap<
  "keyboardFretboard" | "notationPlayer" | "play" | "rhythmTapper"
> = {
  keyboardFretboard: defineActivityRenderer({
    badge: ({ fields }) => (fields.byEar ? "earTraining" : null),
    explain: {
      load: () =>
        import("./keyboard-fretboard/keyboard-fretboard-explain").then(
          (module) => module.KeyboardFretboardExplain,
        ),
      when: ({ content: { check, fields }, isCorrect }) =>
        !isCorrect &&
        !isKeyboardMelody(fields) &&
        !fields.instruments.includes("piano") &&
        (check.kind === "interaction" || Boolean(fields.byEar)),
    },
    load: () =>
      import("./keyboard-fretboard/keyboard-fretboard-activity").then(
        (module) => module.KeyboardFretboardActivity,
      ),
    template: "keyboardFretboard",
  }),
  notationPlayer: defineActivityRenderer({
    load: async () => {
      const [module] = await Promise.all([
        import("./notation-player/notation-player-activity"),
        notationEngine.load(),
      ]);

      return module.NotationPlayerActivity;
    },
    template: "notationPlayer",
  }),
  play: defineActivityRenderer({
    load: () => import("./play/play-activity").then((module) => module.PlayActivity),
    template: "play",
  }),
  rhythmTapper: defineActivityRenderer({
    badge: "tapAlong",
    load: () =>
      import("./rhythm-tapper/rhythm-tapper-activity").then(
        (module) => module.RhythmTapperActivity,
      ),
    template: "rhythmTapper",
  }),
};
