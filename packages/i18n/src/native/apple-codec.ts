import createAppleCodec from "@eloqnt/format-apple-xcstrings";

type Localization = { stringUnit?: { value: string }; substitutions?: Record<string, unknown> };

type Catalog = {
  sourceLanguage: string;
  strings: Record<string, { localizations?: Record<string, Localization> }>;
};

type Messages = ReturnType<ReturnType<typeof createAppleCodec>["decodeAll"]>;
type ArgumentFormats = Map<string, Map<string, Map<string, string>>>;

const POSITIONAL_SUBSTITUTION = /%%|%\d+\$#@(?<name>[^@]+)@/gu;
const SUBSTITUTION = /%%|%#@(?<name>[^@]+)@/gu;

const POSITIONAL_ARGUMENT =
  /%%|%(?<index>\d+)\$[-#+ 0]*\d*(?:\.\d+)?(?:hh|h|ll|l|q|L|z|t|j)?[@dDiuUxXoOfeEgGcCsSpF]/gu;

const ICU_ARGUMENT = /''|'(?=[{}#])(?:[^']|'')*'|\{(?<name>arg\d+)\}/gu;

function readCatalog(content: string): Catalog {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The upstream codec validates the catalog.
  return JSON.parse(content) as Catalog;
}

function catalogText(catalog: Catalog): string {
  return JSON.stringify(catalog, null, 2)
    .replaceAll(/^(?<key>\s*"(?:[^"\\]|\\.)*"): /gmu, "$<key> : ")
    .replaceAll(
      /^(?<indent> *)(?<key>"(?:[^"\\]|\\.)*" : )\{\}(?<comma>,?)$/gmu,
      "$<indent>$<key>{\n\n$<indent>}$<comma>",
    );
}

function normalizePositions(catalog: Catalog) {
  const positions = new Map<string, Map<string, Map<string, string>>>();

  for (const [id, entry] of Object.entries(catalog.strings)) {
    const byLocale = new Map<string, Map<string, string>>();

    for (const [locale, { stringUnit, substitutions }] of Object.entries(
      entry.localizations ?? {},
    )) {
      if (stringUnit && substitutions) {
        const byName = new Map<string, string>();

        stringUnit.value = stringUnit.value.replaceAll(
          POSITIONAL_SUBSTITUTION,
          (token: string, name?: string) => {
            if (!name || !Object.hasOwn(substitutions, name)) {
              return token;
            }

            byName.set(name, token);
            return `%#@${name}@`;
          },
        );

        byLocale.set(locale, byName);
      }
    }

    if ([...byLocale.values()].some((byName) => byName.size > 0)) {
      positions.set(id, byLocale);
    }
  }

  return positions;
}

function decodeSubstitutionArguments(messages: Messages, sourceLocale: string): ArgumentFormats {
  const ids = new Set(
    messages[sourceLocale]
      ?.filter(({ substitutions }) => Boolean(substitutions))
      .map(({ id }) => id),
  );

  const formats: ArgumentFormats = new Map();

  for (const [locale, entries] of Object.entries(messages)) {
    const byId = new Map<string, Map<string, string>>();

    for (const entry of entries.filter(({ id }) => ids.has(id))) {
      const byName = new Map<string, string>();

      entry.message = entry.message.replaceAll(
        POSITIONAL_ARGUMENT,
        (token: string, index?: string) => {
          if (!index) {
            return token;
          }

          const name = `arg${index}`;
          byName.set(name, token);
          return `{${name}}`;
        },
      );

      if (byName.size > 0) {
        byId.set(entry.id, byName);
      }
    }

    formats.set(locale, byId);
  }

  return formats;
}

function encodeSubstitutionArguments({
  formats,
  messages,
  sourceLocale,
}: {
  formats: ArgumentFormats;
  messages: Messages;
  sourceLocale: string;
}): Messages {
  return Object.fromEntries(
    Object.entries(messages).map(([locale, entries]) => [
      locale,
      entries.map((entry) => {
        const names =
          formats.get(locale)?.get(entry.id) ?? formats.get(sourceLocale)?.get(entry.id);

        return names
          ? {
              ...entry,
              message: entry.message.replaceAll(ICU_ARGUMENT, (token: string, name?: string) =>
                name ? (names.get(name) ?? token) : token,
              ),
            }
          : entry;
      }),
    ]),
  );
}

/**
 * Swift marks the words it draws large or as a link with Markdown's `**`. Catalogs hold it as a tag, so those words
 * read the same as the web's copy, with its own tag or none.
 */
const MARKDOWN_BOLD = /\*\*(?<words>[^*]+)\*\*/gu;
const BOLD_TAG = /<\/?strong>/gu;

function withMessages(messages: Messages, change: (message: string) => string): Messages {
  return Object.fromEntries(
    Object.entries(messages).map(([locale, entries]) => [
      locale,
      entries.map((entry) => ({ ...entry, message: change(entry.message) })),
    ]),
  );
}

// Eloqnt 0.0.10 decodes only bare substitution tokens. Give it those tokens for ICU conversion,
// then restore the positions and the ordinary printf arguments alongside the substitutions.
export default function createXcstringsCodec(): ReturnType<typeof createAppleCodec> {
  const codec = createAppleCodec();
  let positions: ReturnType<typeof normalizePositions>;
  let formats: ArgumentFormats = new Map();

  return {
    decodeAll(content) {
      const catalog = readCatalog(content);
      positions = normalizePositions(catalog);
      const decoded = codec.decodeAll(positions.size > 0 ? JSON.stringify(catalog) : content);
      formats = decodeSubstitutionArguments(decoded, catalog.sourceLanguage);

      return withMessages(decoded, (message) =>
        message.replaceAll(MARKDOWN_BOLD, "<strong>$<words></strong>"),
      );
    },
    encodeAll(messages, context) {
      const content = codec.encodeAll(
        encodeSubstitutionArguments({
          formats,
          messages: withMessages(messages, (message) => message.replaceAll(BOLD_TAG, "**")),
          sourceLocale: context.sourceLocale,
        }),
        context,
      );

      if (!positions?.size) {
        return content;
      }

      const catalog = readCatalog(content);

      for (const [id, byLocale] of positions) {
        for (const [locale, { stringUnit, substitutions }] of Object.entries(
          catalog.strings[id]?.localizations ?? {},
        )) {
          const byName = byLocale.get(locale) ?? byLocale.get(catalog.sourceLanguage);

          if (stringUnit && substitutions && byName?.size) {
            stringUnit.value = stringUnit.value.replaceAll(
              SUBSTITUTION,
              (token: string, name?: string) => (name ? (byName.get(name) ?? token) : token),
            );
          }
        }
      }

      return catalogText(catalog);
    },
    file: codec.file,
  };
}
