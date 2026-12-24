import { getCompanyPath } from "@/lib/company-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { BookOpenIcon, MessagesSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Sending } from "./sending";

/** What the group gets, each part one press from being read. */
export function SendParts({
  company,
  sending: { lessons, practice },
}: {
  company: string;
  sending: Sending;
}) {
  const t = useExtracted();

  return (
    <ListGroup>
      {practice && (
        <ListRowLink href={getCompanyPath(company, `/practice/${practice.id}`)}>
          <ListRowIcon>
            <MessagesSquareIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {lessons
                ? practice.title
                : t({
                    description:
                      "A row that opens a conversation, for whoever is about to send it to their team.",
                    message: "Try it yourself first",
                  })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      )}
      {lessons && (
        <ListRowLink
          end={
            lessons.minutes > 0 && (
              <ListRowTrailing>
                {t("{minutes} min", { minutes: String(lessons.minutes) })}
              </ListRowTrailing>
            )
          }
          href={getCompanyPath(company, lessons.path)}
        >
          <ListRowIcon>
            <BookOpenIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {lessons.count > 0
                ? t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons.count })
                : t({
                    description: "A row that opens the lessons of a course a law asks for.",
                    message: "The lessons",
                  })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      )}
    </ListGroup>
  );
}
