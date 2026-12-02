import { type TricksterActName } from "@zoonk/ui/components/trickster-actor";
import { type SoundName } from "@zoonk/ui/lib/sounds";

/** One mark once a right answer lands, the second from half the shield on; the last one breaks it. */
export function getShieldCracks({ broken, segments }: { broken: number; segments: number }) {
  if (broken <= 0 || segments <= 0) {
    return 0;
  }

  return broken * 2 >= segments ? 2 : 1;
}

/** The answer that decides the duel plays the same as any other: the ending waits for the showdown. */
export function getAnswerBeat(isCorrect: boolean): { act: TricksterActName; sound: SoundName } {
  return isCorrect ? { act: "flinch", sound: "crack" } : { act: "smug", sound: "knock" };
}

export function getEndingBeat(won: boolean): { act: TricksterActName; sound: SoundName } {
  return won ? { act: "defeat", sound: "shatter" } : { act: "triumph", sound: "encore" };
}
