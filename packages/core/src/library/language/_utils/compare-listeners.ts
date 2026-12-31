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
 * Nobody heard the line itself, and one listener, who wasn't told it, heard it turned around: in an
 * accent the others often can't make out the "not". No word of it is forgiven then.
 */
export function findChanged(listeners: readonly Listener[]): Listener | undefined {
  return listeners.find((listener) => listener.changesLine);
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
