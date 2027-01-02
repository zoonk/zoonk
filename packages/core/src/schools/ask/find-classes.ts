import { type Typed, isWordDone, readTyped } from "./read-typed";

type Named = { name: string };
type Piece = { at: number; text: string };

const SHORT = 2;

/** "6A", "6 A" and "6º A" are the same pieces: a 6 and an A. `at` is the word each came from. */
function toPieces(words: readonly string[]): Piece[] {
  return words.flatMap((word, at) => (word.match(/\d+|\D+/gu) ?? []).map((text) => ({ at, text })));
}

const toOwnPieces = (name: string) => toPieces(readTyped(name).words).map(({ text }) => text);

/** What people say of a long name: "5 B" of "Infantil 5 B Tarde". */
function toShortName(own: readonly string[]): string[] {
  const short = own.filter((text) => /\d/u.test(text) || text.length <= SHORT);
  const isEnough = short.length > 1 || (short[0]?.length ?? 0) > 1;
  return isEnough && short.some((text) => /\d/u.test(text)) ? short : [...own];
}

/** How many pieces from `start` say this class, or none when they don't say all of its short name. */
function countSaid({ own, pieces, start }: { own: string[]; pieces: Piece[]; start: number }) {
  const said: string[] = [];

  for (const { text } of pieces.slice(start)) {
    if (!own.includes(text) || said.includes(text)) {
      break;
    }

    said.push(text);
  }

  const order = toShortName(own);
  const inOrder = said.filter((text) => order.includes(text));
  return inOrder.join(" ") === order.join(" ") ? said.length : 0;
}

/**
 * The classes a sentence names, and which of its words did. Several when it says no more than they share.
 */
export function findNamedClasses<Class extends Named>({
  classes,
  words,
}: {
  classes: readonly Class[];
  words: readonly string[];
}): { classes: Class[]; used: number[] } {
  const pieces = toPieces(words);

  const said = classes.flatMap((one) => {
    const own = toOwnPieces(one.name);

    return pieces.flatMap((_, start) => {
      const count = countSaid({ own, pieces, start });
      return count > 0 ? [{ count, one, start }] : [];
    });
  });

  const [best] = said.toSorted((a, b) => b.count - a.count);

  if (!best) {
    return { classes: [], used: [] };
  }

  const same = said.filter(({ count, start }) => count === best.count && start === best.start);

  // "6A" is the class of that name even when there's a "6A Afternoon".
  const whole = same.filter(({ count, one }) => toOwnPieces(one.name).length === count);

  return {
    classes: (whole.length > 0 ? whole : same).map(({ one }) => one),
    used: [...new Set(pieces.slice(best.start, best.start + best.count).map(({ at }) => at))],
  };
}

/** The classes whose name has all of what's typed, as it's typed. */
export function filterClasses<Class extends Named>({
  classes,
  typed,
}: {
  classes: readonly Class[];
  typed: Typed;
}): Class[] {
  const pieces = toPieces(typed.words);

  return classes.filter(({ name }) => {
    const own = toOwnPieces(name);

    return pieces.every(({ at, text }) =>
      own.some((piece) => (isWordDone({ at, typed }) ? piece === text : piece.startsWith(text))),
    );
  });
}
