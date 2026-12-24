import { OwnZoonkRow } from "@/components/given/own-zoonk-row";
import { type seeToday } from "@zoonk/core/teams/today/see-today";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { AnswerRow } from "./answer-row";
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
export function MyToday({ answers, company, companyName, open, returns, today }: Props) {
  const nothing = useNothingWords(companyName);
  const [now, ...next] = open;
  const hasNext = next.length > 0 || answers.length > 0 || returns > 0;

  return (
    <>
      {now ? (
        <TodayNow company={company} item={now} today={today} />
      ) : (
        <p className="text-title text-balance">{nothing}</p>
      )}
      {hasNext && (
        <TodayNext
          answers={answers.map((answer) => (
            <AnswerRow answer={answer} company={company} key={answer.id} />
          ))}
          company={company}
          items={next}
          returns={returns}
          today={today}
        />
      )}
      <OwnZoonkRow />
    </>
  );
}
