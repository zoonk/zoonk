import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { LanguagesIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** A language isn't one course for everybody: each person learns it at their own level. */
export function TriedLanguage({ language }: { language: SupportedLocale }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <ListGroup>
      <ListRow>
        <ListRowIcon>
          <LanguagesIcon />
        </ListRowIcon>
        <ListRowContent className="py-2.5">
          <ListRowTitle className="text-base first-letter:uppercase">
            {new Intl.DisplayNames(locale, { type: "language" }).of(language)}
          </ListRowTitle>
          <ListRowDescription>
            {t({
              description:
                "Under a language a team needs. Its people start with a short test, so each gets lessons at their level.",
              message: "Each person starts at their own level, with calls to practice speaking",
            })}
          </ListRowDescription>
        </ListRowContent>
      </ListRow>
    </ListGroup>
  );
}
