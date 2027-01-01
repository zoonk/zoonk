import { useConditionWords } from "@/components/laws/law-words";
import { readWords } from "@/lib/read-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type Place } from "@zoonk/core/requirements/where";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowNumber,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";

export type Ask = LawCard["asks"][number];

export type Line = {
  detail?: string;
  href: string | null;
  key: string;
  /** The lesson's, from 1, on the first line about it. Undefined where no lesson of ours stands behind it. */
  number?: number | null;
  title: string;
};

export function LawLine({
  line: { detail, href, number, title },
  note,
}: {
  line: Line;
  note?: string;
}) {
  const inside = (
    <>
      {number !== undefined && <ListRowNumber>{number}</ListRowNumber>}
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        {detail && <ListRowDescription>{detail}</ListRowDescription>}
      </ListRowContent>
    </>
  );

  return href ? (
    <ListRowLink href={href}>{inside}</ListRowLink>
  ) : (
    <ListRow className="items-center">
      {inside}
      {note && <ListRowTrailing className="font-sans text-sm">{note}</ListRowTrailing>}
    </ListRow>
  );
}

export function usePlainLine(card: LawCard, place?: Place): (ask: Ask) => Line {
  const locale = useAppLocale();
  const conditionOf = useConditionWords(place);

  return (ask) => ({
    detail: conditionOf(ask, card),
    href: null,
    key: ask.id,
    title: readWords(ask.words, locale),
  });
}
