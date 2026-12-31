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
import { useExtracted } from "next-intl";
import { useClaims } from "./claim-words";
import { LawAsks } from "./law-asks";
import { LawWhomMore } from "./law-leaves-out";
import { LawQuotes } from "./law-quotes";
import { LawRuleList } from "./law-rule-list";
import { pickClauses } from "./law-rules";
import { useConditionWords } from "./law-words";
import { type ToldClaim } from "./use-told";

export type OfLaw = {
  card: LawCard;
  view: LawView;
  /** Ours, once every lesson is written in the page's language. */
  course: Requirement | null;
};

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

  if (!hasLessons(card)) {
    return t({
      description: "Answers “What does it have to cover?”, over the list.",
      message:
        "A person has to teach these, so we have no course for it. Record who taught it and when, and we keep the dates.",
    });
  }

  return findLawCourse(card)
    ? t({
        description:
          "Answers “What does it have to cover?”, over the list, for a training whose course we haven't finished writing.",
        message:
          "Our course on it isn’t ready yet. Give it another way for now, record who took it and when, and we keep the dates.",
      })
    : t({
        description:
          "Answers “What does it have to cover?”, over the list, for a training whose law sets more hours than a course of ours has.",
        message:
          "We don’t have a course that long. Give it another way, record who took it and when, and we keep the dates.",
      });
}

function useCourseQuestions({ card, course, view }: OfLaw): Question[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const more = <LawAsks card={card} course={course} view={view} />;
  const withoutCourse = useWithoutCourse(card, view.rules.place);

  if (!course) {
    return [
      {
        answer: withoutCourse,
        more,
        open: true,
        question: t({
          description: "A company asking what a training it owes has to teach.",
          message: "What does it have to cover?",
        }),
      },
    ];
  }

  return [
    {
      answer: t({
        description:
          "Answers whether our course covers what a law or an official guide asks, over the list of what it asks.",
        message:
          "Check it yourself: each thing is beside the lesson that covers it, with the official text one tap away.",
      }),
      more,
      open: true,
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
    },
    {
      answer: t({
        description: "Answers “What are the lessons?”, over their names. {count} is a number.",
        message:
          "{count, plural, one {# lesson} other {# lessons}} of a few minutes each, and questions on all of it at the end.",
        values: { count: course.lessons.length },
      }),
      more: (
        <ol className="teams-law-asks">
          {course.lessons.map(({ title }) => (
            <li key={title.en}>{readWords(title, locale)}</li>
          ))}
        </ol>
      ),
      question: t({
        description: "A company asking what's in our course.",
        message: "What are the lessons?",
      }),
    },
  ];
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
          open: true,
          question: t({
            description:
              "A company asking whether a law on training was changed or will be, over what changes and when.",
            message: "What’s changing?",
          }),
        },
      ]
    : [];
}

/** In this place, since another's line would open onto nothing. */
function hasMoreOnWhom(card: LawCard, place: Place): boolean {
  return listLeftOut(card, place).length > 0 || listOrdered(card, place).length > 0;
}

export function useLawQuestions({ card, course, view }: OfLaw): Question[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const { rules } = view;
  const { place } = rules;
  const aboutCourse = useCourseQuestions({ card, course, view });
  const news = useNews(card, place);
  const answers = useAnswers(card, view);

  return [
    {
      answer: readWords(readWhom(card, place), locale),
      more: hasMoreOnWhom(card, place) && <LawWhomMore card={card} rules={rules} />,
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
      more: (
        <div className="flex flex-col gap-6">
          <LawRuleList card={card} rules={rules} />
          {course && <CourseLength course={course} place={place} />}
          <LawQuotes card={card} texts={rules.texts} />
        </div>
      ),
      open: true,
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
    ...aboutCourse,
  ];
}
