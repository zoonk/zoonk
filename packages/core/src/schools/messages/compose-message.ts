import { type Localized } from "../places/place-schema";
import {
  type FamilyWords,
  fillWords,
  getFamilyWords,
  joinNames,
} from "./family-words/family-words";
import { type MessageAsks, type MessageText, listOptions } from "./message-asks";

export type ComposedMessage = {
  /** What a button that opens it says. */
  action: string;
  choices: { key: string; label: string }[];
  /** The language of `words`, which is the sender's while nobody translated them. */
  language: string;
  /** What each teacher wrote for a report, by its subject. */
  lines: { name: Localized; subjectKey: string; words: string }[];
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
  switch (asks?.kind) {
    case "absence":
      return [
        { key: "sick", label: family.sick },
        { key: "later", label: family.later },
        { key: "unknown", label: family.unknown },
      ];
    case "yesNo":
      return [
        { key: "yes", label: family.yes },
        { key: "no", label: family.no },
      ];
    case "signature":
      return [{ key: "signed", label: family.signed }];
    case "choice":
      return options.map((label, index) => ({ key: String(index), label }));
    default:
      return [];
  }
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
  switch (asks?.kind) {
    case "absence":
      return fillWords(family.away, { child: names });
    case "arrived":
      return fillWords(family.arrived, { child: names });
    case "meeting":
      return fillWords(family.meeting, { child: names, teacher });
    case "report":
      return fillWords(family.report, { child: names });
    default:
      return fillWords(family.about, { child: names });
  }
}

/** A message as one person reads it: the school's own words in their language, and a sender's translated. */
export function composeMessage({
  asks,
  children,
  language,
  original,
  teacher = "",
  translations,
}: {
  asks: MessageAsks | null;
  /** What each child is called. Every message names them. */
  children: readonly string[];
  /** The reader's. */
  language: string;
  original: { language: string; words: string };
  teacher?: string;
  translations: Partial<Record<string, MessageText>>;
}): ComposedMessage {
  const family = getFamilyWords(language);
  const written: MessageText = { options: listOptions(asks), words: original.words };

  const translated = original.language === language ? undefined : translations[language];
  const text = translated ?? written;

  return {
    action: asks && asks.kind !== "arrived" ? family.answer : family.open,
    choices: toChoices({ asks, family, options: text.options }),
    language: translated || asks?.kind === "absence" ? language : original.language,
    lines:
      asks?.kind === "report"
        ? asks.lines.map(({ name, subjectKey, words }, index) => ({
            name,
            subjectKey,
            words: text.options[index] ?? words,
          }))
        : [],
    title: toTitle({ asks, family, names: joinNames(children, language), teacher }),
    words: asks?.kind === "absence" ? family.what : text.words,
  };
}
