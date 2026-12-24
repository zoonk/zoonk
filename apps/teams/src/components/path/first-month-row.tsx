import { getFirstMonthPath } from "@/lib/month-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { CalendarDaysIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** From somebody's page to their first month. */
export function FirstMonthRow({ company, personId }: { company: string; personId: string }) {
  const t = useExtracted();

  return (
    <ListGroup>
      <ListRowLink href={getFirstMonthPath(company, personId)}>
        <ListRowIcon>
          <CalendarDaysIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {t({
              description: "Row that opens a new person's first month.",
              message: "First month",
            })}
          </ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}
