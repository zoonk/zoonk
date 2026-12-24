import { type GuideMove } from "@zoonk/core/library/activities/guide/guide-contract";
import { useEffect, useEffectEvent } from "react";
import { type GuidePlay } from "./use-guide";

/** Long enough that passing over the right place isn't stopping there. */
const REST_MS = 450;

function isWithin({ right }: Extract<GuideMove, { kind: "set" }>, value: number) {
  return value >= right.from && value <= right.to;
}

/** A control is done when it rests where the turn asks. Anywhere else is still on the way. */
export function useRestingValue(play: GuidePlay) {
  const { move } = play.turn;
  const { typing } = play;

  const isThere =
    move.kind === "set" && typing !== "" && !play.progress.isDone && isWithin(move, Number(typing));

  const press = useEffectEvent((value: string) => play.press(value));

  useEffect(() => {
    if (!isThere) {
      return;
    }

    const rest = setTimeout(() => press(typing), REST_MS);
    return () => clearTimeout(rest);
  }, [isThere, typing]);
}
