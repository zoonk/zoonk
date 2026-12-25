import { useDateWords } from "@/components/given/day";
import { getCompanyPath } from "@/lib/company-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { AwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";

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
