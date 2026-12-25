import { getCompanyPath } from "@/lib/company-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { KeyRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** For a week from the day the last owner deleted their account. */
export function NowOwnsRow({ company, isShown }: { company: string; isShown: boolean }) {
  const t = useExtracted();

  return isShown ? (
    <ListGroup>
      <ListRowLink href={getCompanyPath(company, "/settings/billing")}>
        <ListRowIcon>
          <KeyRoundIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {t({
              description:
                "On a company's Today, for whoever ran it when its last owner left. Opens its plan and bills.",
              message: "You’re the owner now",
            })}
          </ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  ) : null;
}
