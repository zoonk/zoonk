import { getFilePath } from "@/lib/file-paths";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const MONTH_LENGTH = "2027-01".length;

function getMonths({ openedOn, today }: { openedOn: Date; today: Date }): string[] {
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();

  return [month, month - 1]
    .map((index) => toIsoDay(new Date(Date.UTC(year, index, 1))))
    .filter((first) => first.slice(0, MONTH_LENGTH) >= toIsoDay(openedOn).slice(0, MONTH_LENGTH));
}

/** Training with a date is work, so its planned minutes go to whoever pays people. */
export function PayrollRows({
  company,
  openedOn,
  today,
}: {
  company: string;
  openedOn: Date;
  today: Date;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return getMonths({ openedOn, today }).map((month) => (
    <a
      className={LIST_ROW_INTERACTIVE_CLASS}
      download
      href={getFilePath(company, "payroll", month.slice(0, MONTH_LENGTH))}
      key={month}
    >
      <ListRowIcon>
        <DownloadIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>
          {t({
            description: "Row that downloads a table of paid training minutes for a month.",
            message: "Minutes for payroll",
          })}
        </ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        {formatIsoDate({ isoDate: month, locale, role: "sentenceMonth", today: toIsoDay(today) })}
      </ListRowTrailing>
    </a>
  ));
}
