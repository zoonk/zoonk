import { type Localized } from "../places/place-schema";
import {
  type FamilyWords,
  fillWords,
  getFamilyWords,
  joinNames,
} from "./family-words/family-words";
import { getReadingNotice } from "./family-words/reading-notice";
import { type MessageAsks, type MessageText, listChoices, listOptions } from "./message-asks";

export type ComposedMessage = {
  /** What a button that opens it says. */
  action: string;
  choices: { key: string; label: string }[];
  /** The language of `words`, which is the sender's while nobody translated them. */
  language: string;
  /** What each teacher wrote for a report, by its subject. */
  lines: { name: Localized; original: string; subjectKey: string; words: string }[];
  title: string;
  words: string;
};

function toChoices({
  asks,
  family,
  options,
}: {
  asks: MessageAsks | null;
  family: FamilyWords;
  options: readonly string[];
}): ComposedMessage["choices"] {
  if (asks?.kind === "choice") {
    return options.map((label, index) => ({ key: String(index), label }));
  }

  const labels: Partial<Record<string, string>> = {
    later: family.later,
    no: family.no,
    sick: family.sick,
    signed: family.signed,
    unknown: family.unknown,
    yes: family.yes,
  };

  // A photo or a paper is sent, not tapped.
  return listChoices(asks).flatMap((key) => {
    const label = labels[key];
    return label ? [{ key, label }] : [];
  });
}

function toTitle({
  asks,
  family,
  names,
  teacher,
}: {
  asks: MessageAsks | null;
  family: FamilyWords;
  names: string;
  teacher: string;
}): string {
  const titles: Partial<Record<MessageAsks["kind"], string>> = {
    absence: fillWords(family.away, { child: names }),
    arrived: fillWords(family.arrived, { child: names }),
    meeting: fillWords(family.meeting, { child: names, teacher }),
    report: fillWords(family.report, { child: names }),
  };

  if (asks?.kind === "year") {
    return fillWords(asks.isAgain ? family.yearAgain : family.year, { child: names });
  }

  return (asks && titles[asks.kind]) ?? fillWords(family.about, { child: names });
}

/** Kinds that ask nothing back. */
const ONLY_TELLS = new Set<MessageAsks["kind"]>(["arrived", "readingAloud", "report", "year"]);

/** What the school's own rules say, written ahead in every family's language. Null for somebody's own words. */
function getOurWords(asks: MessageAsks | null, language: string): string | null {
  if (asks?.kind === "absence") {
    return getFamilyWords(language).what;
  }

  return asks?.kind === "readingAloud" ? getReadingNotice(language).join("\n\n") : null;
}

/** A message as one person reads it: the school's own words in their language, and a sender's translated. */
export function composeMessage({
  asks,
  children,
  language,
  original,
  teacher,
  translations,
}: {
  asks: MessageAsks | null;
  /** What each child is called. Every message names them. */
  children: readonly string[];
  /** The reader's. */
  language: string;
  original: { language: string; words: string };
  /** Who wants to meet, for a message about a meeting. The one who sent it. */
  teacher: string;
  translations: Partial<Record<string, MessageText>>;
}): ComposedMessage {
  const family = getFamilyWords(language);
  const ours = getOurWords(asks, language);

  const written: MessageText = { options: listOptions(asks), words: original.words };

  const translated = original.language === language ? undefined : translations[language];
  const text = translated ?? written;

  return {
    action: asks && !ONLY_TELLS.has(asks.kind) ? family.answer : family.open,
    choices: toChoices({ asks, family, options: text.options }),
    language: translated || ours !== null ? language : original.language,
    lines:
      asks?.kind === "report"
        ? asks.lines.map(({ name, subjectKey, words }, index) => ({
            name,
            original: words,
            subjectKey,
            words: text.options[index] ?? words,
          }))
        : [],
    title: toTitle({ asks, family, names: joinNames(children, language), teacher }),
    words: ours ?? text.words,
  };
}
