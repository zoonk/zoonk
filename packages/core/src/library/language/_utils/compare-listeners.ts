import { toLineKey } from "../../../language/words/find-words";
import { type Listener } from "./listen-to-recording";

export type HeardText = Pick<Listener, "match" | "transcript">;

function countFlagged({ match }: Listener): number {
  return match?.words.filter((word) => word.status !== "correct").length ?? 0;
}

/** What the learner sees we heard: the listener that heard the most of the line. */
export function pickTranscript(listeners: readonly Listener[]): string {
  return (
    listeners.toSorted((one, other) => countFlagged(one) - countFlagged(other))[0]?.transcript ?? ""
  );
}

/**
 * Two listeners who weren't told the line both heard it turned around, however each wrote it, so
 * something else was said and no word of it is forgiven.
 */
export function findChanged(listeners: readonly Listener[]): Listener | undefined {
  const [first, second] = listeners.filter((listener) => listener.changesLine);
  return second && first;
}

/**
 * From memory, two listeners who weren't told the line writing the same words, which don't say what
 * it means, leave no doubt that something else was said.
 */
export function agreeOnOtherWords({
  language,
  listeners,
}: {
  language: string;
  listeners: readonly Listener[];
}): boolean {
  const others = listeners
    .filter((listener) => listener.saysMeaning === false)
    .map(({ transcript }) => toLineKey({ language, text: transcript }));

  return new Set(others).size < others.length;
}
