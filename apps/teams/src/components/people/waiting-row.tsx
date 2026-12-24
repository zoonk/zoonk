import { getCompanyPath } from "@/lib/company-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { UserPlusIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";

/** Leads to whoever asked to join and waits for a yes. */
export function WaitingRow({
  company,
  people,
}: {
  company: string;
  people: readonly { name: string }[];
}) {
  const t = useExtracted();
  const format = useFormatter();
  const count = people.length;

  return (
    <ListGroup variant="panel">
      <ListRowLink href={getCompanyPath(company, "/people/waiting")}>
        <ListRowIcon>
          <UserPlusIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {count <= 2
              ? t("{count, plural, one {{names} wants to join} other {{names} want to join}}", {
                  count,
                  names: format.list(people.map(({ name }) => name)),
                })
              : t("{count, plural, one {# person wants to join} other {# people want to join}}", {
                  count,
                })}
          </ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}
