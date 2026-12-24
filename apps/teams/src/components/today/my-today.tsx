import { OwnZoonkRow } from "@/components/given/own-zoonk-row";
import { MonthToday } from "@/components/path/month-today";
import { type seeToday } from "@zoonk/core/teams/today/see-today";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { AnswerRow } from "./answer-row";
import { LastDayRow } from "./last-day-row";
import { PracticeRows } from "./practice-rows";
import { TodayNext, TodayNow } from "./today-list";

type Props = z.output<typeof seeToday.output> & { company: string; companyName: string };

function useNothingWords(companyName: string): string {
  const t = useExtracted();

  return t({
    description: "On the Today page of somebody with nothing to do. {company} is a company's name.",
    message: "Nothing from {company} today",
    values: { company: companyName },
  });
}

type Rows = Pick<Props, "answers" | "comingBack" | "returns" | "toShow">;

/** Whether anything besides what they were given is on the page. */
function hasRows({ answers, comingBack, returns, toShow }: Rows): boolean {
  return answers.length > 0 || comingBack.length > 0 || returns > 0 || toShow.length > 0;
}

/** One thing to do now, then what's next, then the way to what's theirs. */
export function MyToday({ company, companyName, month, open, today, ...rest }: Props) {
  const nothing = useNothingWords(companyName);
  const [first, ...others] = open;
  // A first month says what's first, so what else they were given is rows.
  const now = month ? undefined : first;
  const next = month ? open : others;

  return (
    <>
      {month && <MonthToday company={company} month={month} today={today} />}
      {now && <TodayNow company={company} item={now} today={today} />}
      {!now && !month && !hasRows(rest) && <p className="text-title text-balance">{nothing}</p>}
      <MyRows
        company={company}
        items={next}
        title={now || (month && next.length > 0) ? undefined : null}
        today={today}
        {...rest}
      />
      <LastDayRow company={company} day={rest.leavesOn} today={today} />
      <OwnZoonkRow />
    </>
  );
}

/** The same things for whoever runs it, after what waits for them to decide: rows, and nothing when there are none. */
export function MyTodayAfterHome({
  company,
  companyName,
  isEmpty,
  month,
  open,
  today,
  ...rest
}: Props & {
  /** Nothing waits for them to decide either. */
  isEmpty: boolean;
}) {
  const t = useExtracted();
  const nothing = useNothingWords(companyName);

  const hasNone = open.length === 0 && !month && !hasRows(rest);

  return (
    <>
      {month && <MonthToday company={company} month={month} today={today} />}
      {isEmpty && hasNone && <p className="text-title text-balance">{nothing}</p>}
      <MyRows
        company={company}
        items={open}
        title={t({
          description: "Title of the courses the company gave this person.",
          message: "Given to you",
        })}
        today={today}
        {...rest}
      />
      <LastDayRow company={company} day={rest.leavesOn} today={today} />
      <OwnZoonkRow />
    </>
  );
}

function MyRows({
  answers,
  comingBack,
  company,
  items,
  returns,
  title,
  toShow,
  today,
}: Pick<Props, "answers" | "comingBack" | "company" | "returns" | "toShow" | "today"> & {
  items: Props["open"];
  title?: string | null;
}) {
  return items.length > 0 || hasRows({ answers, comingBack, returns, toShow }) ? (
    <TodayNext
      answers={
        <>
          {answers.map((answer) => (
            <AnswerRow answer={answer} company={company} key={answer.id} />
          ))}
          <PracticeRows comingBack={comingBack} company={company} toShow={toShow} />
        </>
      }
      company={company}
      items={items}
      returns={returns}
      title={title}
      today={today}
    />
  ) : null;
}
