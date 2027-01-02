import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type LawCard, type RequirementPlace } from "./requirement-contract";
import { type Place, holdsIn } from "./where";

type Words = LawCard["name"];
type Own = { places: readonly RequirementPlace[]; who?: Words; words?: Words };
type Said = { alsoIn?: readonly Own[]; who?: Words; words?: Words };

function join(words: Words, more: readonly (Words | undefined)[]): Words {
  const said = SUPPORTED_LOCALES.filter((language) => words[language]).map((language) => {
    const text = more
      .flatMap((one) => one?.[language] ?? [])
      .reduce((all, one) => `${all}${all.endsWith(".") ? "" : "."} ${one}`, words[language] ?? "");

    return [language, text] as const;
  });

  return { ...words, ...Object.fromEntries(said) };
}

function withOwn<One extends object>(said: One, place: Place): One {
  const { alsoIn = [], who, words }: Said = said;
  const own = alsoIn.filter(({ places }) => holdsIn(places, place) === "yes");

  if (own.length === 0) {
    return said;
  }

  return {
    ...said,
    // Read once, so nothing says it twice.
    alsoIn: undefined,
    ...(who && {
      who: join(
        who,
        own.map((one) => one.who),
      ),
    }),
    ...(words && {
      words: join(
        words,
        own.map((one) => one.words),
      ),
    }),
  };
}

/** The card as one place reads it, with the sentences that are only about it. The others' stay out of the card itself. */
export function readCardIn<Card extends LawCard>(card: Card, place: Place): Card {
  return {
    ...card,
    asks: card.asks.map((ask) => withOwn(ask, place)),
    groups: card.groups.map((group) => withOwn(group, place)),
    online: card.online.map((clause) => withOwn(clause, place)),
    who: withOwn(card.who, place),
  };
}
