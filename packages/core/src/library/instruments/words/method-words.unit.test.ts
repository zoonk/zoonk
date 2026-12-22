import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { describe, expect, it } from "vitest";
import { instruments } from "../find-instrument";
import { methodOf } from "../method/method-of";
import { methodWords } from "./method-words";

const MAX_SENTENCES = 2;

/** A number, or a letter alone that names a note in some language. `A` and `E` are also words. */
const NAMES_A_PLACE = /\d|(?<![\p{L}’'-])[BCDFGH][♯♭#]?(?![\p{L}’'-])/u;

function textsOf(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }

  return value !== null && typeof value === "object"
    ? Object.values(value).flatMap((item) => textsOf(item))
    : [];
}

describe(methodWords, () => {
  it.each(SUPPORTED_LOCALES)("says every lesson in %s, on the screens it has", (language) => {
    const words = methodWords(language);

    const problems = instruments.flatMap(({ family, id }) =>
      methodOf(id).flatMap(({ key, play, shows }) => {
        const said = words.lessons[family][key];
        const texts = textsOf(said);

        return [
          !said && "has no words",
          said && (said.newThing !== null) !== shows.length > 0 && "explains what it doesn't show",
          texts.some((text) => text.trim() === "") && "has an empty line",
          texts.some((text) => NAMES_A_PLACE.test(text)) && "names a note, a string or a fret",
          texts.some((text) => (text.match(/[.!?。！？]/gu) ?? []).length > MAX_SENTENCES) &&
            "says more than two sentences",
          play.some(({ tune }) => tune && !words.tunes[tune]) && "plays a tune without a name",
        ]
          .filter(Boolean)
          .map((problem) => `${id} ${key} ${String(problem)}`);
      }),
    );

    expect(problems).toStrictEqual([]);
  });

  it.each(SUPPORTED_LOCALES)("never gives one name to two instruments in %s", (language) => {
    const names = Object.values(methodWords(language).instruments).flatMap(({ aliases, name }) =>
      [name, ...aliases].map((text) => text.toLocaleLowerCase(language)),
    );

    expect(names.filter((name, index) => names.indexOf(name) !== index)).toStrictEqual([]);
  });
});
