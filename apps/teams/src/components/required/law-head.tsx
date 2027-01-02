import { useLawPlaceName } from "@/components/laws/law-words";
import { HeadLine, ThingHead } from "@/components/look/thing-head";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { getClock } from "@zoonk/core/requirements/clocks";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type LawRules } from "@zoonk/core/requirements/rules";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { useExtracted } from "next-intl";
import { type WayTaught, useNoCourseLabel } from "./no-course";
import { useEvery } from "./use-rule-words";

type OfLaw = { card: LawCard; rules: LawRules; taught: WayTaught; title: string };

/** Where it holds and how often, or that no law orders it there of everybody. */
export function useLawLine({ card, rules: { place }, taught, title }: OfLaw): string {
  const t = useExtracted();
  const locale = useAppLocale();
  const nameOf = useLawPlaceName();
  const every = useEvery();
  const noCourse = useNoCourseLabel();
  const { everyMonths } = getClock(card, { place });

  if (card.basis === "defense" || card.basis === "goodPractice") {
    return t({
      description:
        "Under the name of a training that helps a company and that no law orders for everybody, such as one on AI.",
      message: "No law asks every company for this",
    });
  }

  const where = nameOf(place);

  const line = [
    // A name keeps its place on one line with a space that never breaks.
    !normalizeString(title).includes(normalizeString(where)) && where,
    noCourse(taught),
    everyMonths !== null && every(everyMonths),
  ]
    .filter(Boolean)
    .join(" · ");

  return `${line.charAt(0).toLocaleUpperCase(locale)}${line.slice(1)}`;
}

export function LawHead({ picture, ...law }: OfLaw & { picture: LessonIcon | null }) {
  const line = useLawLine(law);

  return (
    <ThingHead picture={picture} title={law.title}>
      {line && <HeadLine>{line}</HeadLine>}
    </ThingHead>
  );
}
