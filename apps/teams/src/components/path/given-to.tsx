import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { type SeenPath } from "./row-words";

/** Who gets a first month from now on. Nothing while nobody does. */
export function useGivenTo(): (givenTo: SeenPath["givenTo"]) => string | null {
  const t = useExtracted();
  const locale = useAppLocale();

  return function toWords({ everyone, groups }) {
    if (everyone) {
      return t({
        description: "Under a first month: everybody who joins the company gets it.",
        message: "Whoever joins gets it",
      });
    }

    const names = new Intl.ListFormat(locale, { type: "disjunction" }).format(
      groups.map(({ name }) => name),
    );

    return groups.length > 0
      ? t({
          description:
            "Under a first month: new people of some teams get it. {names} is the teams.",
          message: "Whoever joins {names} gets it",
          values: { names },
        })
      : null;
  };
}

export function GivenTo({ givenTo }: Pick<SeenPath, "givenTo">) {
  const wordsOf = useGivenTo();
  return wordsOf(givenTo);
}
