import { parseJsonOrNull } from "@zoonk/utils/json";
import { useEffect, useEffectEvent, useRef } from "react";
import { z } from "zod";
import { together } from "../activities/_utils/sound-events";
import { useInstrument } from "../activities/_utils/use-instrument";
import { KEYBOARD_FROM } from "../activities/keyboard-fretboard/keyboard-fretboard-notes";
import { type GuidePlay } from "./use-guide";

const keysSchema = z.array(z.number());
const CHORD_GAP = 0.03;

function pressedKeys({ progress }: GuidePlay): number[] {
  const keyboard = progress.scene.find((block) => block.kind === "tool");
  const keys = keysSchema.safeParse(parseJsonOrNull(keyboard?.work.pressed ?? "null"));
  return keys.success ? keys.data : [];
}

/** Each press on a keyboard's turn sounds the keys that are down now, the same way Listen does. */
export function KeyboardSound({ play }: { play: GuidePlay }) {
  const piano = useInstrument("piano");
  const { presses, turn } = play;
  const heard = useRef({ count: presses.length, id: turn.id });

  const sound = useEffectEvent(() => {
    piano.stop();

    void piano.play(
      together(
        pressedKeys(play).map((key) => KEYBOARD_FROM + key),
        { gap: CHORD_GAP },
      ),
    );
  });

  useEffect(() => {
    const before = heard.current;
    heard.current = { count: presses.length, id: turn.id };

    if (before.id === turn.id && presses.length > before.count) {
      sound();
    }
  }, [presses.length, turn.id]);

  return null;
}
