import { toIsoDay } from "@/lib/days";
import { getFilePath } from "@/lib/file-paths";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { ClockIcon, DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const MONTH_LENGTH = "2027-01".length;

/** This month and the one before it, by their first day. */
function getMonths(today: Date): string[] {
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();
  return [month, month - 1].map((index) => toIsoDay(new Date(Date.UTC(year, index, 1))));
}

/** Training with a date is work, whatever a company would rather. Its planned minutes go to whoever pays. */
export function PayrollFiles({ company, today }: { company: string; today: Date }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <ListGroup>
      <ListRow>
        <ListRowIcon>
          <ClockIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent className="py-2.5">
          <ListRowTitle>
            {t({
              description: "Says that a training somebody has to finish by a day is paid work.",
              message: "Training with a date is work",
            })}
          </ListRowTitle>
          <ListRowDescription>
            {t({
              description: "Under a line saying that training with a date is paid work.",
              message: "Its minutes go on the timesheet, the same for everyone who finishes",
            })}
          </ListRowDescription>
        </ListRowContent>
      </ListRow>
      {getMonths(today).map((month) => (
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
            {formatIsoDate({
              isoDate: month,
              locale,
              role: "sentenceMonth",
              today: toIsoDay(today),
            })}
          </ListRowTrailing>
        </a>
      ))}
    </ListGroup>
  );
}
