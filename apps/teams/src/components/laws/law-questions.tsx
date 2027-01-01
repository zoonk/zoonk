import { type Question } from "@/components/questions";
import { readWords } from "@/lib/read-words";
import {
  countCourseMinutes,
  findLawCourse,
  getWayTaught,
  listLongerHours,
} from "@zoonk/core/requirements/course-hours";
import { type LawView, listLeftOut, listOrdered } from "@zoonk/core/requirements/law-views";
import { readWhom } from "@zoonk/core/requirements/laws-here";
import { type LawCard, type Requirement } from "@zoonk/core/requirements/requirement-contract";
import { hasLessons } from "@zoonk/core/requirements/requirements";
import { type Place, holdsFor } from "@zoonk/core/requirements/where";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { useExtracted } from "next-intl";
import { useClaims } from "./claim-words";
import { LawAsks } from "./law-asks";
import { LawQuotes, listQuoted } from "./law-quotes";
import { LawRuleList } from "./law-rule-list";
import { pickClauses, useLawRules } from "./law-rules";
import { LawWhomMore } from "./law-whom-more";
import { useConditionWords } from "./law-words";
import { type ToldClaim } from "./use-told";

export type OfLaw = { card: LawCard; view: LawView };

/** Where no course of ours teaches it, what the company does instead. */
function useWithoutCourse(card: LawCard, place: Place): string {
  const t = useExtracted();

  if (getWayTaught(card, { place }) === "noCourse") {
    return t({
      description:
        "Answers “What does it have to cover?”, over the list, for a training Zoonk has no course on.",
      message:
        "We don’t have a course on it yet. When your people take it somewhere else, record who and when, and we keep the dates.",
    });
  }

  return hasLessons(card)
    ? t({
        description:
          "Answers “What does it have to cover?”, over the list, for a training whose law sets more hours than a course of ours has.",
        message:
          "We don’t have a course that long. Give it another way, record who took it and when, and we keep the dates.",
      })
    : t({
        description: "Answers “What does it have to cover?”, over the list.",
        message:
          "A person has to teach these, so we have no course for it. Record who taught it and when, and we keep the dates.",
      });
}

function useCoverage({ card, view }: OfLaw): Question {
  const t = useExtracted();
  const course = findLawCourse(card);
  const more = <LawAsks card={card} course={course} view={view} />;
  const withoutCourse = useWithoutCourse(card, view.rules.place);

  if (!course) {
    return {
      answer: withoutCourse,
      more,
      question: t({
        description: "A company asking what a training it owes has to teach.",
        message: "What does it have to cover?",
      }),
    };
  }

  return {
    answer: t({
      description:
        "Answers whether our course covers what a law or an official guide asks, over the list of what it asks.",
      message:
        "Check it yourself: each thing is beside the lesson that covers it, with the official text one tap away.",
    }),
    more,
    question:
      card.basis === "law"
        ? t({
            description: "A company asking about our course on the law this page is about.",
            message: "Does this course cover what the law asks?",
          })
        : t({
            description:
              "A company asking about our course on a subject that official guides speak of and no law orders.",
            message: "Does this course cover what the guides say?",
          }),
  };
}

function CourseLength({ course, place }: { course: Requirement; place: Place }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const conditionOf = useConditionWords();
  const minutes = countCourseMinutes(course);

  const longer = new Set(
    listLongerHours(course)
      .filter((hours) => holdsFor(hours, { place }) !== "no")
      .flatMap((hours) => conditionOf({ for: { ...hours.for, groups: undefined } }, course) || []),
  );

  return (
    <p>
      {longer.size > 0
        ? t({
            description:
              "Under the hours a law sets. {places} are those that ask for more than our course has, such as “Connecticut” or “People work in Chicago”.",
            message:
              "Our course is about {minutes, number} minutes, which isn’t enough for some: {places}. There, give it another way and record who took it and when.",
            values: { minutes, places: new Intl.ListFormat(locale).format(longer) },
          })
        : t({
            description: "Under the hours a law sets, on a page about the course we have on it.",
            message: "Our course is about {minutes, number} minutes.",
            values: { minutes },
          })}
    </p>
  );
}

/** Everything a law says of dates and papers, with its own words for whoever checks us. */
function LawWhen({
  card,
  course,
  rules,
}: {
  card: LawCard;
  course: Requirement | null;
  rules: LawView["rules"];
}) {
  const t = useExtracted();
  const { notRead } = useLawRules({ card, rules });
  const quoted = listQuoted(card, rules.texts);

  return (
    <div className="flex flex-col gap-6">
      <LawRuleList card={card} rules={rules} />
      {notRead && (
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Under what a law asks. {list} are parts of it we haven't read, such as “how long it takes and what happens without it”.",
            message: "We haven’t read yet: {list}.",
            values: { list: notRead },
          })}
        </p>
      )}
      {course && <CourseLength course={course} place={rules.place} />}
      {quoted.length > 0 && (
        <Disclosure
          summary={t({
            description:
              "Opens the exact words of a law's articles that what we say of it stands on.",
            message: "In the law’s own words",
          })}
        >
          <LawQuotes texts={quoted} />
        </Disclosure>
      )}
    </div>
  );
}

function toLine(told: readonly ToldClaim[]): string {
  return told
    .map(({ condition, text }) => [condition, text].filter(Boolean).join(": "))
    .map((line) => line.charAt(0).toUpperCase() + line.slice(1).replace(/\.$/u, ""))
    .join(". ")
    .concat(".");
}

/** One line for each, which search engines read by itself: what each group owes is in the rows under it. */
function useAnswers(card: LawCard, { rules }: LawView) {
  const locale = useAppLocale();
  const claims = useClaims(card, rules.place);

  const groups = rules.groups.flatMap((rule) => {
    const group = card.groups.find(({ id }) => id === rule.id);
    return group ? [{ group, rule }] : [];
  });

  const [main] = groups;

  return {
    online: toLine(claims.online(pickClauses(card.online, rules.online))),
    when: main
      ? toLine([
          ...claims.first(pickClauses(main.group.first, main.rule.first)),
          ...claims.again(pickClauses(main.group.again, main.rule.again)),
        ])
      : "",
    who: new Intl.ListFormat(locale).format(
      groups.map(({ group }) => readWords(group.who, locale)),
    ),
  };
}

function useNews(card: LawCard, place: Place): Question[] {
  const t = useExtracted();
  const locale = useAppLocale();

  const [first, ...rest] = [...(card.changes ?? []), ...(card.coming ?? [])]
    .filter((change) => holdsFor(change, { place }) !== "no")
    .map((change) => readWords(change.words, locale));

  return first
    ? [
        {
          answer: first,
          more: rest.length > 0 && rest.map((words) => <p key={words}>{words}</p>),
          question: t({
            description:
              "A company asking whether a law on training was changed or will be, over what changes and when.",
            message: "What’s changing?",
          }),
        },
      ]
    : [];
}

/** At most six, all closed: what a page says without a press is its poster and its lessons. */
export function useLawQuestions({ card, view }: OfLaw): Question[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const { rules } = view;
  const { place } = rules;
  const course = findLawCourse(card);
  const coverage = useCoverage({ card, view });
  const news = useNews(card, place);
  const answers = useAnswers(card, view);
  const leftOut = listLeftOut(card, place);
  const ordered = listOrdered(card, place);

  const questions: Question[] = [
    {
      answer: readWords(readWhom(card, place), locale),
      more: leftOut.length + ordered.length > 0 && (
        <LawWhomMore card={card} leftOut={leftOut} ordered={ordered} />
      ),
      question: t({
        description: "Over whom a law on training is for, and whom it leaves out.",
        message: "Whom is it for?",
      }),
    },
    {
      answer: answers.who,
      question: t({
        description: "A company asking which of its people take a training.",
        message: "Who takes it?",
      }),
    },
    {
      answer: answers.when,
      isInMore: true,
      more: <LawWhen card={card} course={course} rules={rules} />,
      question: t({
        description: "A company asking by when and how often its people take a training.",
        message: "By when, how often and what do I keep?",
      }),
    },
    {
      answer: answers.online,
      question: t({
        description: "A company asking whether a training can be given on a screen.",
        message: "Can it be online?",
      }),
    },
    ...news,
    coverage,
  ];

  return questions.map((question) => ({ ...question, open: false }));
}
