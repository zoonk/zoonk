import { type Question, Questions } from "@/components/questions";
import { readWords } from "@/lib/read-words";
import {
  countCourseMinutes,
  findLawCourse,
  getWayTaught,
  listLongerHours,
} from "@zoonk/core/requirements/course-hours";
import { type LawCard, type Requirement } from "@zoonk/core/requirements/requirement-contract";
import { hasLessons, listLawTexts } from "@zoonk/core/requirements/requirements";
import { listEveryRule } from "@zoonk/core/requirements/rules";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { type ToldClaim, useClaims } from "./claim-words";
import { LawAsks } from "./law-asks";
import { LawQuotes } from "./law-quotes";
import { LawRuleList } from "./law-rules";
import { useLawPlaceName } from "./law-words";

function LawSources({ card }: { card: LawCard }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const isoDate = card.texts[0]?.readOn ?? "";

  const words = {
    date: formatIsoDate({ isoDate, locale, role: "sentence", today: isoDate, year: "always" }),
  };

  return (
    <>
      {card.basis === "law"
        ? t({
            description:
              "Beside what a law asks of companies. {date} is a day, such as December 23, 2026.",
            message: "We read the law on {date} and show what it asks. This isn’t legal advice.",
            values: words,
          })
        : t({
            description:
              "Beside what official guides say to companies, where no law orders a training. {date} is a day, such as December 23, 2026.",
            message:
              "We read the official texts on {date} and show what they say. This isn’t legal advice.",
            values: words,
          })}
      <span className="teams-law-texts">
        {listLawTexts(card).map(({ id, title, url }) => (
          <a href={url} key={id}>
            {title}
          </a>
        ))}
      </span>
    </>
  );
}

type OfLaw = {
  card: LawCard;
  /** Ours, once every lesson is written in the page's language. */
  course: Requirement | null;
};

function useWithoutCourse(card: LawCard): string {
  const t = useExtracted();

  const [place = { country: "" }] = card.places;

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

function useCourseQuestions({ card, course }: OfLaw): Question[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const more = <LawAsks card={card} course={course} />;
  const withoutCourse = useWithoutCourse(card);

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

function CourseLength({ course }: { course: Requirement }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const nameOf = useLawPlaceName();
  const minutes = countCourseMinutes(course);

  const places = new Set(
    listLongerHours(course).flatMap((hours) =>
      (hours.for?.places ?? []).map((place) => nameOf(place)),
    ),
  );

  return (
    <p>
      {places.size > 0
        ? t({
            description:
              "Under the hours a law sets. {places} are the places that ask for more than our course has, such as Chicago.",
            message:
              "Our course is about {minutes, number} minutes, which isn’t enough in {places}. There, give it another way and record who took it and when.",
            values: { minutes, places: new Intl.ListFormat(locale).format(places) },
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
function useAnswers(card: LawCard) {
  const locale = useAppLocale();
  const claims = useClaims(card);
  const rules = listEveryRule(card);
  const [main] = card.groups;

  return {
    rules,
    sentences: {
      online: toLine(claims.online(card.online)),
      when: main ? toLine([...claims.first(main.first), ...claims.again(main.again)]) : "",
      who: new Intl.ListFormat(locale).format(card.groups.map(({ who }) => readWords(who, locale))),
    },
  };
}

export function LawQuestions({ card, course }: OfLaw) {
  const t = useExtracted();
  const locale = useAppLocale();
  const aboutCourse = useCourseQuestions({ card, course });

  const ordered = (card.orderedFor ?? []).map(({ words }) => readWords(words, locale));

  const [first, ...rest] = [
    ...(card.changes ?? []).map((change) => readWords(change.words, locale)),
    ...(card.coming ?? []).map((change) => readWords(change.words, locale)),
  ];

  const news: Question[] = first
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

  const { rules, sentences } = useAnswers(card);

  const items: Question[] = [
    {
      answer: readWords(card.who.words, locale),
      more: ordered.length > 0 && (
        <>
          <p className="teams-law-yours">
            {t({
              description:
                "Over a list of the companies a law obliges, on a page about a training most companies aren't obliged to give.",
              message: "A law does order it for some",
            })}
          </p>
          <ul className="teams-law-asks">
            {ordered.map((words) => (
              <li key={words}>{words}</li>
            ))}
          </ul>
        </>
      ),
      question: t({
        description: "A company asking whether it has to give a training.",
        message: "Does my company need it?",
      }),
    },
    {
      answer: sentences.who,
      question: t({
        description: "A company asking which of its people take a training.",
        message: "Who takes it?",
      }),
    },
    {
      answer: sentences.when,
      isInMore: true,
      more: (
        <div className="flex flex-col gap-6">
          <LawRuleList card={card} rules={rules} />
          {course && <CourseLength course={course} />}
          <LawQuotes card={card} />
        </div>
      ),
      open: true,
      question: t({
        description: "A company asking by when and how often its people take a training.",
        message: "By when, how often and what do I keep?",
      }),
    },
    {
      answer: sentences.online,
      question: t({
        description: "A company asking whether a training can be given on a screen.",
        message: "Can it be online?",
      }),
    },
    ...news,
    ...aboutCourse,
  ];

  return (
    <Questions
      help={<LawSources card={card} />}
      items={items}
      title={
        card.basis === "law" || card.basis === "maybe"
          ? t({
              description: "Over the questions about one law on training.",
              message: "What the law asks",
            })
          : t({
              description:
                "Over the questions about a training that official guides speak of and no law orders for everybody.",
              message: "What the guides say",
            })
      }
    />
  );
}
