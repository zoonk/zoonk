"use client";

import { MoreMenu } from "@/components/more-menu";
import { getCompanyPath } from "@/lib/company-paths";
import { getFilePath } from "@/lib/file-paths";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@zoonk/ui/components/dropdown-menu";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";
import {
  ClockIcon,
  DownloadIcon,
  HistoryIcon,
  ListChecksIcon,
  PlusIcon,
  UndoIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type AddedList, useUndoList } from "./people-lists";
import { usePicking } from "./picking";

const MONTH_LENGTH = "2027-01".length;

/** This month and the last one, from when the company opened. */
function listMonths({ openedOn, today }: { openedOn: Date; today: Date }): string[] {
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();

  return [month, month - 1]
    .map((index) => toIsoDay(new Date(Date.UTC(year, index, 1))))
    .filter((first) => first.slice(0, MONTH_LENGTH) >= toIsoDay(openedOn).slice(0, MONTH_LENGTH));
}

export function PeopleBar({
  company,
  hasSeveral,
  isWaitedFor,
  list,
  openedOn,
  today,
}: {
  company: string;
  /** Enough people to pick some of them. */
  hasSeveral: boolean;
  /** Somebody waits for an answer right under it, which is what the page asks for. */
  isWaitedFor: boolean;
  /** The last one somebody added, while it can be taken back. */
  list: AddedList | null;
  openedOn: Date;
  today: Date;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { start } = usePicking();
  const undo = useUndoList({ company, list });

  return (
    <div className="flex items-center gap-2">
      <LearnLink
        className={buttonVariants({ size: "bar", variant: isWaitedFor ? "outline" : "default" })}
        href={getCompanyPath(company, "/people/add")}
      >
        <PlusIcon aria-hidden="true" data-icon="inline-start" />
        <span className="max-sm:sr-only">{t("Add people")}</span>
      </LearnLink>
      <MoreMenu busy={undo.pending}>
        {hasSeveral && (
          <DropdownMenuItem onClick={start}>
            <ListChecksIcon aria-hidden="true" />
            {t({
              description:
                "Menu item: picks several people from a list, to write to them or give them a course.",
              message: "Select people",
            })}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem render={<LearnLink href={getCompanyPath(company, "/people/left")} />}>
          <HistoryIcon aria-hidden="true" />
          {t({
            description: "Menu item: opens the people who left a company.",
            message: "Who left",
          })}
        </DropdownMenuItem>
        {undo.label && (
          <DropdownMenuItem onClick={undo.press}>
            <UndoIcon aria-hidden="true" />
            {undo.label}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<a download href={getFilePath(company, "training")} />}>
          <DownloadIcon aria-hidden="true" />
          {t({
            description:
              "Menu item: downloads a table of what everybody at a company was given and finished.",
            message: "Export who did what",
          })}
        </DropdownMenuItem>
        {listMonths({ openedOn, today }).map((month) => (
          <DropdownMenuItem
            key={month}
            render={
              <a download href={getFilePath(company, "payroll", month.slice(0, MONTH_LENGTH))} />
            }
          >
            <ClockIcon aria-hidden="true" />
            {t({
              description:
                "Menu item: downloads a table of paid training minutes for a month, for whoever pays people. {month} is a month's name.",
              message: "Minutes for payroll, {month}",
              values: {
                month: formatIsoDate({
                  isoDate: month,
                  locale,
                  role: "sentenceMonth",
                  today: toIsoDay(today),
                }),
              },
            })}
          </DropdownMenuItem>
        ))}
      </MoreMenu>
      {undo.dialog}
    </div>
  );
}
