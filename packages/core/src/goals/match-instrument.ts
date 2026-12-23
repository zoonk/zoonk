import { SUPPORTED_LOCALES, type SupportedLocale, getContentLocale } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { findInstrument } from "../library/instruments/find-instrument";
import { methodOf } from "../library/instruments/method/method-of";
import { type InstrumentId, instrumentIdSchema } from "../library/instruments/play-contract";
import { methodWords } from "../library/instruments/words/method-words";
import { type InstrumentChoice } from "./instrument-choice-contract";

/** The order choices are offered in; the rest follow it. */
const MOST_PLAYED: readonly InstrumentId[] = [
  "guitar",
  "piano",
  "voice",
  "ukulele",
  "violin",
  "bassGuitar",
  "flute",
  "altoSax",
  "cello",
  "trumpet",
  "clarinet",
  "accordion",
  "mandolin",
  "tenorSax",
  "viola",
  "trombone",
  "doubleBass",
];

const OFFERED = [...new Set([...MOST_PLAYED, ...instrumentIdSchema.options])];

/** Another language's name for one of ours that people who use this language say for something else. */
const MEANS_SOMETHING_ELSE: Partial<Record<SupportedLocale, readonly string[]>> = {
  de: ["alto"],
  en: ["alto"],
  es: ["alto"],
  it: ["alto"],
  pt: ["alto", "viola"],
};

type TaughtInstrument = InstrumentChoice & {
  /** Its name and what people type for it, as `toKey` writes them. */
  keys: ReadonlySet<string>;
};

/** Turkish has a dotless i, whose capital is the letter every other language writes as "I". */
function toKey(text: string): string {
  return normalizeString(text.normalize("NFKC"))
    .replaceAll("ı", "i")
    .replaceAll(/[^\p{L}\p{M}\p{N}]/gu, "");
}

function readTaught(locale: SupportedLocale): TaughtInstrument[] {
  const { instruments } = methodWords(locale);

  return OFFERED.flatMap((id) => {
    const instrument = findInstrument(id);
    const { aliases, name } = instruments[id];

    return instrument && methodOf(id).length > 0
      ? [
          {
            family: instrument.family,
            id,
            keys: new Set([name, ...aliases].map((text) => toKey(text))),
            name,
          },
        ]
      : [];
  });
}

/** The method is part of the build, so each language is read once a process. */
const taughtByLocale = new Map<SupportedLocale, TaughtInstrument[]>();

function listTaught(locale: SupportedLocale): TaughtInstrument[] {
  const known = taughtByLocale.get(locale) ?? readTaught(locale);
  taughtByLocale.set(locale, known);
  return known;
}

function toChoice({ family, id, name }: TaughtInstrument): InstrumentChoice {
  return { family, id, name };
}

/** The instruments with a method, named in the learner's language. */
export function listInstrumentChoices(language: string): InstrumentChoice[] {
  const locale = getContentLocale(language);
  return locale ? listTaught(locale).map((instrument) => toChoice(instrument)) : [];
}

export function findInstrumentChoice({
  id,
  language,
}: {
  id: string | null;
  language: string;
}): InstrumentChoice | null {
  return id === null
    ? null
    : (listInstrumentChoices(language).find((choice) => choice.id === id) ?? null);
}

/**
 * The instrument a goal's words name, by its name or what people type for it: whole names only, in
 * the learner's language first, since one word can name two instruments in two languages. Null
 * when no name or more than one fits.
 */
export function matchInstrument({
  language,
  text,
}: {
  language: string;
  text: string;
}): InstrumentChoice | null {
  const own = getContentLocale(language);
  const named = toKey(text);

  if (!own || !named) {
    return null;
  }

  const namedIn = (locale: SupportedLocale) =>
    listTaught(locale).flatMap(({ id, keys }) => (keys.has(named) ? [id] : []));

  const inOwn = namedIn(own);
  const elsewhere = MEANS_SOMETHING_ELSE[own]?.includes(named) ? [] : SUPPORTED_LOCALES;

  const found = new Set(inOwn.length > 0 ? inOwn : elsewhere.flatMap((locale) => namedIn(locale)));

  const [id] = found;

  return id && found.size === 1 ? findInstrumentChoice({ id, language }) : null;
}
