"use client";

import { helpDraft } from "@/lib/typed-drafts";
import { type NumbersAnswer, type QueryAnswer } from "@zoonk/core/schools/ask/query-answer";
import { type SchoolQuery } from "@zoonk/core/schools/ask/school-query";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { putAwayOnScreenKeyboard } from "@zoonk/learn/questions/answer-field";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { AnswerPicture } from "./answer-picture";
import { ExportAnswerButton } from "./export-answer-button";
import { PlansFound } from "./plans-found";
import { TopicsFound } from "./topics-found";
import { useAnswerSentence, useNumberNames } from "./use-answer-words";
import { type Said, useQuestion } from "./use-question";

const MAX_QUESTION = 300;

const ANY: SchoolQuery = {
  by: "whole",
  classIds: [],
  gradeKeys: [],
  kind: "attendance",
  point: null,
  subjectKeys: [],
  termKey: null,
  topic: null,
  when: null,
};

/** Where the people behind a number are. */
const WHO_WAITS: Partial<Record<SchoolQuery["kind"], `/${string}`>> = {
  familiesWaiting: "/today",
  unexplained: "/absences",
};

/** Each is a question already read, so pressing one asks no model. */
function useExamples() {
  const t = useExtracted();

  return [
    {
      query: { ...ANY, by: "class", kind: "attendance", when: "today" },
      text: t("How many came today, by class?"),
    },
    {
      query: { ...ANY, by: "month", kind: "attendance", when: "year" },
      text: t("How was attendance each month?"),
    },
    {
      query: { ...ANY, by: "grade", kind: "students" },
      text: t("How many students are in each grade?"),
    },
  ] satisfies { query: SchoolQuery; text: string }[];
}

function useTimeNames(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    lastWeek: t("Last week"),
    thisMonth: t("This month"),
    thisWeek: t("This week"),
    today: t("Today"),
    year: t({ description: "Since the school year began.", message: "This year" }),
  };
}

function Choices({
  answer: { choices, gap },
  onChoose,
  words,
}: {
  answer: Extract<QueryAnswer, { is: "askBack" }>;
  onChoose: (query: SchoolQuery) => void;
  words: Words | null;
}) {
  const t = useExtracted();
  const names = { ...useNumberNames(words), ...useTimeNames() } as Partial<Record<string, string>>;

  const questions = {
    kind: t({ description: "Asks what somebody wants to know.", message: "What about it?" }),
    subject: t("Which subject?"),
    when: t({ description: "Asks for which days somebody wants a number.", message: "When?" }),
    where: t({ description: "Asks for which class or grade.", message: "Which one?" }),
  };

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold tracking-tight">{questions[gap]}</h2>
      <div className="flex flex-wrap gap-2">
        {choices.map(({ key, name, query }) => (
          <Button
            key={key}
            onClick={() => onChoose(query)}
            size="lg"
            type="button"
            variant="outline"
          >
            {name ?? names[key] ?? key}
          </Button>
        ))}
      </div>
    </div>
  );
}

function Numbers({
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
  const { parts, period, query, scope, term } = answer;
  const page = WHO_WAITS[query.kind];
  const [from, to] = period ? [formatDate(period.from, "row"), formatDate(period.to, "row")] : [];
  const about = [...scope, term, from === to ? from : `${from} – ${to}`].filter(Boolean).join(", ");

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

function NoAnswer({ question, why }: { question: string; why: string }) {
  const t = useExtracted();

  const reasons: Partial<Record<string, string>> = {
    failed: t({
      description: "A question couldn't be looked up, such as without internet.",
      message: "That didn’t get through. Try again.",
    }),
    future: t("Nobody can count what hasn’t happened yet."),
    person: t({
      description: "Why a question about one teacher or student isn't answered with a number.",
      message: "Numbers here are never about one person.",
    }),
    private: t({
      description: "Why a question about health, money or families isn't answered.",
      message: "That’s private, so it isn’t counted here.",
    }),
    tooMany: t("That’s a lot of questions for one day. Ask again tomorrow."),
  };

  const isUnknown = why === "notHere" || why === "other";

  return (
    <div className="flex flex-col items-start gap-4">
      <p className="text-lg">
        {reasons[why] ??
          t({
            description: "A question about a school that our numbers can't answer.",
            message: "There’s nothing here that answers that.",
          })}
      </p>
      {isUnknown && question && (
        <LearnLink
          className={buttonVariants({ variant: "outline" })}
          href="/help"
          onClick={() => helpDraft.keep(question)}
        >
          {t({
            description: "Over what somebody typed, to send it to the people who make the app.",
            message: "Ask the Zoonk team",
          })}
        </LearnLink>
      )}
    </div>
  );
}

function Answer({
  answer,
  canExport,
  onChoose,
  question,
  schoolId,
  words,
}: {
  answer: NonNullable<Said["answer"]>;
  canExport: boolean;
  onChoose: (query: SchoolQuery) => void;
  question: string;
  schoolId: string;
  words: Words | null;
}) {
  if (typeof answer === "string") {
    return <NoAnswer question={question} why={answer} />;
  }

  if (answer.is === "refused") {
    return <NoAnswer question={question} why={answer.why} />;
  }

  if (answer.is === "askBack") {
    return <Choices answer={answer} onChoose={onChoose} words={words} />;
  }

  if (answer.is === "plans") {
    return <PlansFound answer={answer} />;
  }

  return answer.is === "topics" ? (
    <TopicsFound items={answer.items} />
  ) : (
    <Numbers answer={answer} canExport={canExport} schoolId={schoolId} words={words} />
  );
}

/** A question about the school, and its answer in one sentence over the picture it comes from. */
export function AskScreen({
  canExport,
  schoolId,
  words,
}: {
  canExport: boolean;
  schoolId: string;
  words: Words | null;
}) {
  const t = useExtracted();
  const examples = useExamples();
  const { ask, choose, said, setTyped, typed } = useQuestion(schoolId);
  const { answer, isLooking } = said;

  const label = t({
    description: "The field for a question about a school's own numbers, such as attendance.",
    message: "Ask about your school",
  });

  return (
    <div className="flex flex-col gap-10">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          putAwayOnScreenKeyboard();
          ask(typed);
        }}
      >
        <InputGroup className="h-12">
          <InputGroupAddon>
            {isLooking ? <Spinner aria-hidden="true" /> : <SearchIcon aria-hidden="true" />}
          </InputGroupAddon>
          <InputGroupInput
            aria-label={label}
            autoComplete="off"
            className="text-base"
            enterKeyHint="search"
            maxLength={MAX_QUESTION}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={label}
            value={typed}
          />
        </InputGroup>
      </form>
      <div aria-busy={isLooking} aria-live="polite" className="aria-busy:opacity-60">
        {answer && (
          <Answer
            answer={answer}
            canExport={canExport}
            onChoose={choose}
            question={typed}
            schoolId={schoolId}
            words={words}
          />
        )}
        {!answer && !isLooking && (
          <div className="flex flex-col items-start gap-2">
            {examples.map(({ query, text }) => (
              <Button
                key={text}
                onClick={() => {
                  setTyped(text);
                  choose(query);
                }}
                type="button"
                variant="outline"
              >
                {text}
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
