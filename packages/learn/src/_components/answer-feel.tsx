"use client";

import { type SoundName, playSound, preloadSounds } from "@zoonk/ui/lib/sounds";
import { createContext, use, useEffect, useMemo, useRef } from "react";
import { useStoryHost } from "../session/story/story-host";

/**
 * What a question's answer controls take from the run that draws them: `arrives` while the verdict
 * shown is the one a press just earned, so its marks draw in once, and `onPick` to answer a pick
 * with the run's sound and tap.
 */
export type AnswerFeel = { arrives: boolean; onPick: () => void };

const QUIET_FEEL: AnswerFeel = { arrives: false, onPick: () => null };

export const AnswerFeelContext = createContext<AnswerFeel>(QUIET_FEEL);

export function useAnswerFeel(): AnswerFeel {
  return use(AnswerFeelContext);
}

/**
 * Plays `sound` once as `check` lands. `check` is the run's own verdict object, new for each check,
 * so a render again, or a screen that opens on a verdict already given, stays quiet.
 */
export function useCheckSound({
  check,
  silent,
  sound,
}: {
  check: object | null;
  silent: boolean;
  sound: SoundName | null;
}) {
  const played = useRef(check);

  useEffect(() => {
    if (played.current === check) {
      return;
    }

    played.current = check;

    if (check && sound) {
      playSound(sound, { silent });
    }
  }, [check, silent, sound]);
}

/**
 * A question run's sounds, as a lesson plays them: a pick answers with `select`, and each check with
 * `right` or `miss`. A check with no verdict (`isCorrect` null), such as "I'm not sure", is quiet.
 */
export function useQuestionRunFeel({
  check,
  isCorrect,
}: {
  check: object | null;
  isCorrect: boolean | null;
}): AnswerFeel {
  const silent = !useStoryHost()?.soundsEnabled;

  useEffect(() => {
    preloadSounds(["select", "right", "miss", "done"]);
  }, []);

  const verdict = isCorrect ? "right" : "miss";
  useCheckSound({ check, silent, sound: isCorrect === null ? null : verdict });

  return useMemo(
    () => ({ arrives: true, onPick: () => playSound("select", { silent }) }),
    [silent],
  );
}
