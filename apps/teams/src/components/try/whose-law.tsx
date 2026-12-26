import { useLawPlaceName, usePlaceNames } from "@/components/laws/law-words";
import { getLawPath, getLawPlace, isForOtherStates, isForStates, listLawsBeside } from "@/lib/laws";
import { readWords } from "@/lib/read-words";
import { getStartHref } from "@/lib/start-path";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard, hasLessons } from "@zoonk/core/requirements/requirements";
import { CHOICE_CHIP_CLASS, PICKED_CHIP_CLASS } from "@zoonk/learn/_components/choice-chips";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted, useFormatter } from "next-intl";

function useWhere(): (card: LawCard) => string {
  const t = useExtracted();
  const format = useFormatter();
  const nameOf = useLawPlaceName();
  const countries = usePlaceNames();

  return (card) => {
    if (isForOtherStates(card)) {
      return t({
        description:
          "At the end of a row of American states, each with its own law on a training: every state that has none of its own.",
        message: "Another state",
      });
    }

    return isForStates(card)
      ? format.list(card.places.map((place) => nameOf(place)))
      : countries[getLawPlace(card)];
  };
}

/**
 * Nobody said where their team is yet, so a law's course says whose it is, and the other states are one press away. A
 * state's law we have no course on opens its page.
 */
export function WhoseLaw({ cardId }: { cardId: string }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const toWhere = useWhere();
  const card = findLawCard(cardId);

  if (!card) {
    return null;
  }

  const laws = listLawsBeside(card);

  if (laws.length === 1) {
    return <p className="text-muted-foreground text-reading">{toWhere(card)}</p>;
  }

  return (
    <nav
      aria-label={t({
        description:
          "Name of a row of states, each with its own law on one training. The one picked is whose course is on the page.",
        message: "Whose law",
      })}
      className="flex flex-wrap gap-2"
    >
      {laws.map((law) => (
        <a
          aria-current={law.id === card.id ? "page" : undefined}
          className={cn(CHOICE_CHIP_CLASS, "press", law.id === card.id && PICKED_CHIP_CLASS)}
          href={
            hasLessons(law)
              ? getStartHref({ locale, need: readWords(law.name, locale) })
              : getPathname({ href: getLawPath(law), locale })
          }
          key={law.id}
        >
          {toWhere(law)}
        </a>
      ))}
    </nav>
  );
}
