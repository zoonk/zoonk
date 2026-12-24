import { getCompanyPath } from "@/lib/company-paths";
import { getColleaguePath } from "@/lib/practice-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { MessageCircleIcon, UsersIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** What's always there to practice: with a colleague, which costs nothing, and one's own for whoever has the company's box. */
export async function WaysToPractice({ company, hasOwn }: { company: string; hasOwn: boolean }) {
  const t = await getExtracted();

  return (
    <ListGroup>
      {hasOwn && (
        <ListRowLink href={getCompanyPath(company, "/practice/own")}>
          <ListRowIcon>
            <MessageCircleIcon />
          </ListRowIcon>
          <ListRowContent className="py-2.5">
            <ListRowTitle>{t("Practice a conversation of your own")}</ListRowTitle>
            <ListRowDescription>
              {t({
                description: "Under something at work that no company sees.",
                message: "Only you see it",
              })}
            </ListRowDescription>
          </ListRowContent>
        </ListRowLink>
      )}
      <ListRowLink href={getColleaguePath(company)}>
        <ListRowIcon>
          <UsersIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Practice with a colleague")}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}
