import { describe, expect, it } from "vitest";
import createXcstringsCodec from "./apple-codec.ts";

const KEY = "%lld questions are blank and %lld are flagged.";

function plural(argNum: number, unit: string) {
  return {
    argNum,
    formatSpecifier: "lld",
    variations: {
      plural: {
        one: { stringUnit: { state: "translated", value: `%arg ${unit}` } },
        other: { stringUnit: { state: "translated", value: `%arg ${unit}s` } },
      },
    },
  };
}

const english = {
  stringUnit: { state: "translated", value: "%1$#@blank@ and %2$#@flagged@." },
  substitutions: { blank: plural(1, "blank question"), flagged: plural(2, "flagged question") },
};

const german = {
  stringUnit: { state: "translated", value: "%2$#@flagged@ und %1$#@blank@." },
  substitutions: { blank: plural(1, "leere Frage"), flagged: plural(2, "markierte Frage") },
};

describe("positioned String Catalog plurals", () => {
  it("decodes both plural forms and preserves argument positions when a target locale is rewritten", () => {
    const catalog = {
      sourceLanguage: "en",
      strings: { [KEY]: { localizations: { de: german, en: english } } },
      version: "1.0",
    };

    const codec = createXcstringsCodec();
    const decoded = codec.decodeAll(JSON.stringify(catalog));

    expect(decoded.de?.[0]?.message).toBe(
      "{flagged, plural, one {# markierte Frage} other {# markierte Frages}} und {blank, plural, one {# leere Frage} other {# leere Frages}}.",
    );

    expect(
      JSON.parse(codec.encodeAll({ de: decoded.de ?? [] }, { sourceLocale: "en" })),
    ).toStrictEqual(catalog);
  });

  it("uses source argument positions for a translation in a new locale", () => {
    const codec = createXcstringsCodec();

    codec.decodeAll(
      JSON.stringify({
        sourceLanguage: "en",
        strings: { [KEY]: { localizations: { en: english } } },
        version: "1.0",
      }),
    );

    const encoded: unknown = JSON.parse(
      codec.encodeAll(
        {
          de: [
            {
              description: [],
              id: KEY,
              message:
                "{flagged, plural, one {# markierte Frage} other {# markierte Fragen}} und {blank, plural, one {# leere Frage} other {# leere Fragen}}.",
              references: [],
            },
          ],
        },
        { sourceLocale: "en" },
      ),
    );

    expect(encoded).toMatchObject({
      strings: {
        [KEY]: {
          localizations: {
            de: {
              stringUnit: german.stringUnit,
              substitutions: { blank: { argNum: 1 }, flagged: { argNum: 2 } },
            },
          },
        },
      },
    });
  });

  it("round-trips ordinary arguments alongside a plural substitution", () => {
    const id = "%@ in %lld days";
    const score = "%lld of %lld goals";

    const catalog = {
      sourceLanguage: "en",
      strings: {
        [id]: {
          localizations: {
            en: {
              stringUnit: { state: "translated", value: "%1$@ in %2$#@days@" },
              substitutions: { days: plural(2, "day") },
            },
          },
        },
        [score]: {
          localizations: {
            en: {
              stringUnit: { state: "translated", value: "%1$#@count@" },
              substitutions: { count: plural(1, "of %2$lld goal") },
            },
          },
        },
      },
      version: "1.0",
    };

    const codec = createXcstringsCodec();

    const decoded = codec.decodeAll(JSON.stringify(catalog));

    expect(decoded.en?.[0]?.message).toBe("{arg1} in {days, plural, one {# day} other {# days}}");

    expect(decoded.en?.[1]?.message).toBe(
      "{count, plural, one {# of {arg2} goal} other {# of {arg2} goals}}",
    );

    const written: unknown = JSON.parse(
      codec.encodeAll(
        {
          de: [
            {
              description: [],
              id,
              message: "In {days, plural, one {# Tag} other {# Tagen}}: {arg1}",
              references: [],
            },
            {
              description: [],
              id: score,
              message: "{count, plural, one {Von {arg2} passt #} other {Von {arg2} passen #}}",
              references: [],
            },
          ],
        },
        { sourceLocale: "en" },
      ),
    );

    expect(written).toMatchObject({
      strings: {
        [id]: {
          localizations: {
            de: {
              stringUnit: { value: "In %2$#@days@: %1$@" },
              substitutions: { days: { argNum: 2 } },
            },
          },
        },
        [score]: {
          localizations: {
            de: {
              stringUnit: { value: "%1$#@count@" },
              substitutions: {
                count: {
                  argNum: 1,
                  variations: {
                    plural: {
                      one: { stringUnit: { value: "Von %2$lld passt %arg" } },
                      other: { stringUnit: { value: "Von %2$lld passen %arg" } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
  });
});

describe("Markdown bold in a String Catalog", () => {
  it("reads as a tag and is written back as Markdown", () => {
    const id = "**%lld** of **%lld** right";
    const value = "**%1$lld** of **%2$lld** right";

    const catalog = {
      sourceLanguage: "en",
      strings: { [id]: { localizations: { en: { stringUnit: { state: "translated", value } } } } },
      version: "1.0",
    };

    const codec = createXcstringsCodec();
    const [message] = codec.decodeAll(JSON.stringify(catalog)).en ?? [];

    expect(message?.message).toBe("<strong>{arg1}</strong> of <strong>{arg2}</strong> right");

    const encoded: unknown = JSON.parse(
      codec.encodeAll({ en: message ? [message] : [] }, { sourceLocale: "en" }),
    );

    expect(encoded).toStrictEqual(catalog);
  });
});
