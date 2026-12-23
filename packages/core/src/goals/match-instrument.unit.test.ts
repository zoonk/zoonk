import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { describe, expect, it } from "vitest";
import { instrumentIdSchema } from "../library/instruments/play-contract";
import { methodWords } from "../library/instruments/words/method-words";
import { listInstrumentChoices, matchInstrument } from "./match-instrument";

describe(matchInstrument, () => {
  it.each(SUPPORTED_LOCALES)(
    "knows every name and alias in %s, however it's written",
    (language) => {
      const { instruments } = methodWords(language);

      const missed = instrumentIdSchema.options.flatMap((id) =>
        [instruments[id].name, ...instruments[id].aliases].flatMap((name) =>
          [name, name.toUpperCase(), ` ${name.normalize("NFD")} `].flatMap((text) =>
            matchInstrument({ language, text })?.id === id ? [] : [`${id}: ${text}`],
          ),
        ),
      );

      expect(missed).toStrictEqual([]);
    },
  );

  it("never guesses an instrument Zoonk doesn't teach, or one it's only part of", () => {
    const unknown = ["drums", "bagpipes", "guitar and drums", "air guitar", "cavaquinho", "", "?"];

    expect(unknown.map((text) => matchInstrument({ language: "en", text }))).toStrictEqual(
      unknown.map(() => null),
    );
  });

  it("reads the bare word people type as the instrument most of them mean", () => {
    const typed = [
      ["de", "Flöte", "flute"],
      ["en", "keyboard", "piano"],
      ["es", "flauta", "flute"],
      ["it", "flauto", "flute"],
      ["pt", "contrabaixo", "bassGuitar"],
      ["pt", "flauta", "flute"],
      ["tr", "org", "piano"],
    ] as const;

    expect(typed.map(([language, text]) => matchInstrument({ language, text })?.id)).toStrictEqual(
      typed.map((row) => row[2]),
    );
  });

  it("knows a word names something else where the learner lives, whatever it is elsewhere", () => {
    expect(matchInstrument({ language: "pt", text: "viola" })).toBeNull();
    expect(matchInstrument({ language: "es", text: "viola" })?.id).toBe("viola");
  });

  it("offers every instrument it teaches once", () => {
    const ids = listInstrumentChoices("en").map(({ id }) => id);

    expect(ids.toSorted()).toStrictEqual([...instrumentIdSchema.options].toSorted());
  });
});
