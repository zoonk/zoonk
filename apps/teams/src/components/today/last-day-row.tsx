import { useDateWords } from "@/components/given/day";
import { getCompanyPath } from "@/lib/company-paths";
import { toIsoDay } from "@/lib/days";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { AwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** For somebody whose last day is set: the way to what goes with them. */
export function LastDayRow({
  company,
  day,
  today,
}: {
  company: string;
  day: Date | null;
  today: Date;
}) {
  const t = useExtracted();
  const words = useDateWords(today);

  return day ? (
    <ListGroup>
      <ListRowLink href={getCompanyPath(company, "/leaving")}>
        <ListRowIcon>
          <AwardIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Your last day is {day}", { day: words(toIsoDay(day)) })}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  ) : null;
}
