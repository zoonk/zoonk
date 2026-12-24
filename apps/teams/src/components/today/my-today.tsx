import { OwnZoonkRow } from "@/components/given/own-zoonk-row";
import { type seeToday } from "@zoonk/core/teams/today/see-today";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { AnswerRow } from "./answer-row";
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

/** One thing to do now, then what's next, then the way to what's theirs. */
export function MyToday({ company, companyName, open, today, ...rest }: Props) {
  const nothing = useNothingWords(companyName);
  const [now, ...next] = open;

  return (
    <>
      {now ? (
        <TodayNow company={company} item={now} today={today} />
      ) : (
        <p className="text-title text-balance">{nothing}</p>
      )}
      <MyRows company={company} items={next} today={today} {...rest} />
      <OwnZoonkRow />
    </>
  );
}

/** The same things for whoever runs it, after what waits for them to decide: rows, and nothing when there are none. */
export function MyTodayAfterHome({
  company,
  companyName,
  isEmpty,
  open,
  today,
  ...rest
}: Props & {
  /** Nothing waits for them to decide either. */
  isEmpty: boolean;
}) {
  const t = useExtracted();
  const nothing = useNothingWords(companyName);

  const hasNone =
    open.length === 0 &&
    rest.answers.length === 0 &&
    rest.comingBack.length === 0 &&
    rest.returns === 0 &&
    rest.toShow.length === 0;

  return (
    <>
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
  title?: string;
}) {
  const hasPractice = comingBack.length > 0 || toShow.length > 0;

  return items.length > 0 || answers.length > 0 || returns > 0 || hasPractice ? (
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
