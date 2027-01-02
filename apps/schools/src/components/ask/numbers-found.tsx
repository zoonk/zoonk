import { type NumbersAnswer } from "@zoonk/core/schools/ask/query-answer";
import { type SchoolQuery } from "@zoonk/core/schools/ask/school-query";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { AnswerPicture } from "./answer-picture";
import { ExportAnswerButton } from "./export-answer-button";
import { useAnswerSentence } from "./use-answer-words";

/** Where the people behind a number are. */
const WHO_WAITS: Partial<Record<SchoolQuery["kind"], `/${string}`>> = {
  familiesWaiting: "/today",
  unexplained: "/absences",
};

/** The answer in one sentence, what it's about, and the picture it comes from. */
export function NumbersFound({
  answer,
  canExport,
  schoolId,
  words,
}: {
  answer: NumbersAnswer;
  canExport: boolean;
  schoolId: string;
  words: Words | null;
}) {
  const t = useExtracted();
  const say = useAnswerSentence(words);
  const formatDate = useFormatIsoDate();
  const { comparedWith, parts, period, query, scope, term } = answer;
  const page = WHO_WAITS[query.kind];

  const sayPeriod = ({ from, to }: { from: string; to: string }) =>
    [...new Set([from, to].map((day) => formatDate(day, "row")))].join(" – ");

  const before = comparedWith?.period ? sayPeriod(comparedWith.period) : comparedWith?.term;

  const about = [
    ...scope,
    term,
    period && sayPeriod(period),
    before &&
      t({
        description:
          "After what a number is about, such as “Term 4, compared with Term 3”. {before} is the term or the days before.",
        message: "compared with {before}",
        values: { before },
      }),
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-semibold tracking-tight text-balance">{say(answer)}</h2>
        {about && <p className="text-muted-foreground text-sm">{about}</p>}
      </div>
      {parts.length > 1 && <AnswerPicture answer={answer} />}
      {page && Boolean(parts[0]?.value) && (
        <LearnLink className={cn(buttonVariants({ variant: "outline" }), "self-start")} href={page}>
          {t("See who")}
        </LearnLink>
      )}
      {canExport && !page && parts.length > 0 && (
        <span>
          <ExportAnswerButton answer={answer} schoolId={schoolId} />
        </span>
      )}
    </div>
  );
}
