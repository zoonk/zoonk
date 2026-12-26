import { readWords } from "@/lib/read-words";
import { getRequirementPath } from "@/lib/required-paths";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CalendarIcon } from "lucide-react";
import { type Requirement } from "./part-words";

/** A row that leads to what's new in a law, while a change of it is on its way. */
export function LawChangeRow({
  card,
  company,
  required: { changesOn, id },
}: {
  card: LawCard;
  company: string;
  required: Requirement;
}) {
  const locale = useAppLocale();
  const change = changesOn && card.changes?.find(({ since }) => since === changesOn);

  return (
    change && (
      <ListGroup>
        <ListRowLink href={getRequirementPath(company, id, "/change")}>
          <ListRowIcon>
            <CalendarIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{readWords(change.words, locale)}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    )
  );
}
