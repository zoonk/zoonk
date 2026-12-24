import { type Question, Questions } from "@/components/questions";
import { readWords } from "@/lib/laws";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { hasLessons } from "@zoonk/core/requirements/requirements";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { LawAsks } from "./law-asks";

/** The official texts, and the day we read them. */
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
        {card.texts.map(({ id, title, url }) => (
          <a href={url} key={id}>
            {title}
          </a>
        ))}
      </span>
    </>
  );
}

function useCourseQuestions(card: LawCard): Question[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const more = <LawAsks card={card} />;

  if (!hasLessons(card)) {
    return [
      {
        answer: t({
          description: "Answers “What does it have to cover?”, over the list.",
          message:
            "A person has to teach these, so we have no course for it. Record who taught it and when, and we keep the dates.",
        }),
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
        values: { count: card.lessons.length },
      }),
      more: (
        <ol className="teams-law-asks">
          {card.lessons.map(({ title }) => (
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

/** What a company asks about a law, answered from its card. */
export function LawQuestions({ card }: { card: LawCard }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const course = useCourseQuestions(card);

  const ordered = (card.orderedFor ?? []).map(({ words }) => readWords(words, locale));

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
      answer: readWords(card.who.people, locale),
      question: t({
        description: "A company asking which of its people take a training.",
        message: "Who takes it?",
      }),
    },
    {
      answer: readWords(card.when.words, locale),
      open: true,
      question: t({
        description: "A company asking when a training has to be repeated.",
        message: "How often?",
      }),
    },
    {
      answer: readWords(card.time.words, locale),
      open: true,
      question: t({
        description: "A company asking how long a training has to take.",
        message: "How many hours?",
      }),
    },
    {
      answer: readWords(card.online.words, locale),
      question: t({
        description: "A company asking whether a training can be given on a screen.",
        message: "Can it be online?",
      }),
    },
    {
      answer: readWords(card.proof.words, locale),
      question: t({
        description: "A company asking what record of a training it has to have.",
        message: "What do I have to keep?",
      }),
    },
    ...course,
  ];

  return (
    <Questions
      help={<LawSources card={card} />}
      items={items}
      title={
        card.basis === "law"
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
