import { useDateWords, useDayWords } from "@/components/given/day";
import { useGivenTitle } from "@/components/given/given-title";
import { toFacePerson } from "@/components/look/to-face-person";
import { getHref } from "@/components/today/get-href";
import { LanguageButton } from "@/components/today/work-button";
import { getCompanyPath } from "@/lib/company-paths";
import { getGivenPath, getPracticePath, getReturnsPath } from "@/lib/learn-paths";
import { type QueueEntry } from "@zoonk/core/teams/today/order-queue";
import { type TodayItem, type seeToday } from "@zoonk/core/teams/today/see-today";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { AnswerQuestion, ReadAnswer } from "./answer-sheets";
import { NewPersonButtons, TickButton } from "./entry-buttons";
import { DayMark, MainLink, drawPeople, drawPicture, drawPractice } from "./item-parts";
import { type QueueItem } from "./queue-item";
import { type OnHome } from "./use-decision-items";

type EntryOf<Kind extends QueueEntry["kind"]> = Extract<QueueEntry, { kind: Kind }>;

const GIVER_SIZE = 22;

/** By its own picture, or a sticker of what kind of thing it is. */
const KIND_STICKERS = {
  language: "globe",
  meeting: "handshake",
  news: "megaphone",
  situation: "speech bubble",
  task: "notebook",
  training: "open book",
} as const;

export function useStartWords() {
  const t = useExtracted();

  return (isStarted: boolean): string =>
    isStarted
      ? t("Continue")
      : t({
          description: "[start-button] Begins an activity, lesson, goal, or other learning flow.",
          message: "Start",
        });
}

function useGivenLine({ today }: Pick<OnHome, "today">) {
  const t = useExtracted();
  const toDay = useDayWords(today);

  return ({ dueOn, givenBy, isExcused, kind, waitsForPerson, words }: TodayItem) => {
    if (kind === "news" && words) {
      return words;
    }

    if (waitsForPerson) {
      return t({
        description: "Under something to do at work. {name} is who confirms it was done.",
        message: "{name} says when it’s done",
        values: { name: getFirstName(waitsForPerson) },
      });
    }

    const day = dueOn && !isExcused ? toDay(dueOn, "sentence") : null;
    const isToday = dueOn && Number(dueOn) === Number(today);
    const name = givenBy ? getFirstName(givenBy.name) : "";

    const from = isToday
      ? t({
          description:
            "Under a course somebody has to finish today. {name} is the coworker who gave it to them.",
          message: "From {name}, for today",
          values: { name },
        })
      : t({
          description:
            "Under a course: the coworker who gave it, and the day it's for, such as “From Leo, by Wednesday”.",
          message: "{hasDay, select, yes {From {name}, by {day}} other {From {name}}}",
          values: { day: day ?? "", hasDay: day ? "yes" : "no", name },
        });

    if (givenBy) {
      return (
        <span className="inline-flex items-center gap-2">
          <PersonFace isNamed person={toFacePerson(givenBy)} size={GIVER_SIZE} />
          {from}
        </span>
      );
    }

    return (
      day &&
      t({
        description:
          "The day something is for, over its title. {day} is a weekday, such as Friday, or a date, such as January 15.",
        message: "By {day}",
        values: { day },
      })
    );
  };
}

function drawGiven({ kind, picture, who }: TodayItem) {
  return who ? drawPractice(who) : drawPicture(picture ?? getSticker(KIND_STICKERS[kind]));
}

function useDone() {
  const t = useExtracted();

  return (title: string): string =>
    t({
      description: "After somebody said they did something on their list. {title} is that thing.",
      message: "{title}: done",
      values: { title },
    });
}

function useGivenItem(onHome: OnHome) {
  const { company, ground, today } = onHome;
  const t = useExtracted();
  const titleOf = useGivenTitle();
  const toDay = useDayWords(today);
  const toLine = useGivenLine(onHome);
  const toStart = useStartWords();
  const toDone = useDone();

  const toActions = (item: TodayItem) => {
    const next = getHref(company, item);

    if (next) {
      return <MainLink href={next}>{toStart(item.isStarted)}</MainLink>;
    }

    if (item.kind === "language" && item.language) {
      return (
        <LanguageButton company={company} language={item.language} size="lg" workId={item.id} />
      );
    }

    return item.waitsForPerson ? null : (
      <TickButton
        company={company}
        isNews={item.kind === "news"}
        settled={item.kind === "news" ? titleOf(item) : toDone(titleOf(item))}
        workId={item.id}
      />
    );
  };

  return (item: TodayItem): QueueItem => {
    const { dueOn, id, isExcused, isRequired, kind, lessons } = item;
    const drawn = drawGiven(item);
    const { subject } = drawn;
    const hasCompanyColor = subject.kind === "sticker" && !isRequired;

    return {
      ...drawn,
      actions: toActions(item),
      // A card opens the course, whose cover says what's next in it.
      href: kind === "training" ? getGivenPath(company, id) : (getHref(company, item) ?? undefined),
      key: id,
      line: toLine(item),
      mark: isExcused
        ? t({
            description: "At the end of a course's row: the person doesn't need to take it for now.",
            message: "Excused",
          })
        : dueOn && <DayMark>{toDay(dueOn)}</DayMark>,
      share: lessons && lessons.total > 0 ? lessons.done / lessons.total : undefined,
      subject: hasCompanyColor ? { ...subject, ground } : subject,
      title: titleOf(item),
    };
  };
}

function useMonthStop(onHome: OnHome) {
  const { company, ground, today } = onHome;
  const toDay = useDayWords(today);
  const toStart = useStartWords();
  const toDone = useDone();
  const locale = useAppLocale();

  return ({ item, open }: EntryOf<"monthStop">): QueueItem => {
    const { at, dueOn, title, who, workId } = item;
    const href = open && getHref(company, open);
    const isToday = dueOn && Number(dueOn) === Number(today);
    const day = isToday && at ? formatTimeOfDay({ locale, time: at }) : dueOn && toDay(dueOn);

    const drawn = open?.who
      ? drawPractice(open.who)
      : who
        ? drawPeople([toFacePerson(who)], ground)
        : drawPicture(item.picture ?? getSticker(item.kind === "learn" ? "open book" : "notebook"), {
            ground,
          });

    return {
      ...drawn,
      actions: href ? (
        <MainLink href={href}>{toStart(item.startedOn !== null)}</MainLink>
      ) : (
        <TickButton company={company} settled={toDone(title)} workId={workId} />
      ),
      key: workId,
      line: day,
      share:
        open?.lessons && open.lessons.total > 0
          ? open.lessons.done / open.lessons.total
          : undefined,
      title,
    };
  };
}

/** What's theirs to do, whoever gave it. */
export function useOwnItem(
  onHome: OnHome,
): (entry: Exclude<QueueEntry, { kind: EntryKindOfDecision }>) => QueueItem {
  const { company, ground, today } = onHome;
  const t = useExtracted();
  const toDay = useDayWords(today);
  const toDate = useDateWords(today);
  const toGiven = useGivenItem(onHome);
  const toStop = useMonthStop(onHome);
  const toStart = useStartWords();
  const toDone = useDone();

  return (entry) => {
    switch (entry.kind) {
      case "given":
        return toGiven(entry.item);
      case "monthStop":
        return toStop(entry);
      case "question": {
        const { from, id, words } = entry.question;

        const title = t({
          description: "Somebody asked a colleague a question. {name} is who asked.",
          message:
            "{isNamed, select, yes {{name} asked you something} other {Somebody asked you something}}",
          values: { isNamed: from ? "yes" : "no", name: from ? getFirstName(from.name) : "" },
        });

        return {
          ...(from
            ? drawPeople([toFacePerson(from)], ground)
            : drawPicture(getSticker("speech bubble"), { ground })),
          actions: <AnswerQuestion company={company} id={id} title={title} words={words} />,
          key: id,
          line: <span className="line-clamp-3 wrap-anywhere">{words}</span>,
          title,
        };
      }
      case "newPerson": {
        const { dueOn, isBefore, kind, look, personId, personName, title, workId } = entry.row;
        const name = getFirstName(personName);

        const what =
          kind === "say"
            ? title
            : t({
                description: "Something to do for a new person at work, such as “Coffee together, Noah”.",
                message: "{what}, {name}",
                values: { name, what: title },
              });

        return {
          ...drawPeople([toFacePerson({ id: personId, look, name: personName })], ground),
          actions: (
            <NewPersonButtons
              asks={kind === "say"}
              company={company}
              settled={toDone(what)}
              workId={workId}
            />
          ),
          key: workId,
          line: t({
            description:
              "Under something to do for a new person at work. {name} is that person and {isAhead} whether their first day is still to come, on {day}.",
            message: "{isAhead, select, yes {{name} starts soon. It’s for {day}} other {{name} is new}}",
            values: { day: toDay(dueOn, "sentence"), isAhead: isBefore ? "yes" : "no", name },
          }),
          mark: isBefore ? <DayMark>{toDay(dueOn)}</DayMark> : undefined,
          title: what,
        };
      }
      case "answer": {
        const { asked, from, id, kind, words } = entry.answer;

        const title = from
          ? t({
              description: "A row, and the title of what it opens. {name} is a person who answered.",
              message: "{name} answered you",
              values: { name: getFirstName(from.name) },
            })
          : t({
              description: "A row, and the title of what it opens: the company answered a question.",
              message: "You have an answer",
            });

        const href =
          kind === "practice" ? getCompanyPath(company, `/practice/shown/${id}`) : undefined;

        return {
          ...(from
            ? drawPeople([toFacePerson(from)], ground)
            : drawPicture(getSticker("speech bubble"), { ground })),
          actions: href ? (
            <MainLink href={href}>
              {t({
                description: "A button. Opens an answer or a draft to read.",
                message: "Read it",
              })}
            </MainLink>
          ) : (
            <ReadAnswer asked={asked} company={company} id={id} title={title} words={words} />
          ),
          href,
          key: id,
          line: <span className="line-clamp-2 wrap-anywhere">{words}</span>,
          title,
        };
      }
      case "toShow": {
        const { runId, runs, situationId, title, to, who, workId } = entry.ask;

        const pick = runId
          ? getCompanyPath(company, `/practice/run/${runId}/show`)
          : getCompanyPath(company, `/practice/pick/${workId}`);

        // With a colleague nothing was written down, so there's one to have first.
        const href = runs === 0 ? getPracticePath({ company, situationId, workId }) : pick;

        return {
          ...(who ? drawPractice(who) : drawPicture(getSticker("speech bubble"))),
          actions: (
            <MainLink href={href}>
              {runs === 0
                ? toStart(false)
                : t({ description: "A button. Picks which practice to show.", message: "Pick one" })}
            </MainLink>
          ),
          href,
          key: `show:${workId}`,
          line: title,
          title: t({
            description:
              "Somebody's lead asked them to show one practice, which they pick. {name} is the lead.",
            message: "Show {name} a practice",
            values: { name: getFirstName(to) },
          }),
        };
      }
      case "someoneNew": {
        const { picture, situationId, title, who } = entry.practice;
        const href = getPracticePath({ company, situationId });

        return {
          ...(who ? drawPractice(who) : drawPicture(picture)),
          actions: <MainLink href={href}>{toStart(false)}</MainLink>,
          href,
          key: `back:${situationId}`,
          line: t({
            description:
              "Under a conversation somebody practiced days ago. Another made-up person has the same problem.",
            message: "Someone new writes about this",
          }),
          title,
        };
      }
      case "returns": {
        const href = getReturnsPath(company);

        return {
          ...drawPicture(getSticker("puzzle piece")),
          actions: <MainLink href={href}>{toStart(false)}</MainLink>,
          href,
          key: "returns",
          title: t({
            description: "Row that opens questions somebody got wrong on an earlier day.",
            message: "{count, plural, one {# question} other {# questions}} to see again",
            values: { count: entry.count },
          }),
        };
      }
      case "lastDay": {
        const href = getCompanyPath(company, "/leaving");

        return {
          ...drawPicture(getSticker("certificate")),
          actions: (
            <MainLink href={href}>
              {t({
                description: "A button. Opens the certificates somebody takes along as they leave.",
                message: "Take your certificates",
              })}
            </MainLink>
          ),
          href,
          key: "lastDay",
          title: t("Your last day is {day}", { day: toDate(toIsoDay(entry.day)) }),
        };
      }
      case "nowOwns": {
        const href = getCompanyPath(company, "/settings/billing");
        const { wasLeavingOn } = entry;

        return {
          ...drawPicture(getSticker("key"), { ground }),
          actions: <MainLink href={href}>{t("Plan and bills")}</MainLink>,
          href,
          key: "nowOwns",
          line:
            wasLeavingOn &&
            t({
              description:
                "Under “You’re the owner now”, for somebody whose last day was said before that. {day} is a date, such as April 15.",
              message: "{day} isn’t your last day anymore",
              values: { day: toDate(toIsoDay(wasLeavingOn)) },
            }),
          title: t({
            description:
              "On a company's first page, for whoever ran it when its last owner left. Opens its plan and bills.",
            message: "You’re the owner now",
          }),
        };
      }
      default:
        return entry satisfies never;
    }
  };
}

type Finished = z.output<typeof seeToday.output>["finished"][number];

/** What they did, which can be opened again. */
export function toFinishedItem(company: string, { id, kind, picture, title, who }: Finished): QueueItem {
  return {
    ...(who ? drawPractice(who) : drawPicture(picture)),
    actions: null,
    href: kind === "training" ? getGivenPath(company, id) : getCompanyPath(company, "/practice"),
    key: `finished:${id}`,
    state: "done",
    title,
  };
}
