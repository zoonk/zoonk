import { readWords } from "@/lib/laws";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CalendarIcon } from "lucide-react";

/** What's on its way in a law with no day yet, so nobody is surprised by it. */
export function Coming({ card: { coming } }: { card: LawCard }) {
  const locale = useAppLocale();

  return (
    coming && (
      <ListGroup>
        {coming.map(({ words }) => (
          <ListRow key={words.en}>
            <ListRowIcon>
              <CalendarIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent className="py-3">
              <ListRowTitle className="font-normal">{readWords(words, locale)}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        ))}
      </ListGroup>
    )
  );
}
