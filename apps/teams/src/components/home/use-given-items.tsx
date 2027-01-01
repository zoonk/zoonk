import { useDueValues, useDueWords } from "@/components/given/day";
import { GivenLine } from "@/components/given/given-line";
import { useGivenTitle } from "@/components/given/given-title";
import { toFacePerson } from "@/components/look/to-face-person";
import { getHref } from "@/components/today/get-href";
import { getGivenPath } from "@/lib/learn-paths";
import { type QueueEntry } from "@zoonk/core/teams/today/order-queue";
import { type TodayItem } from "@zoonk/core/teams/today/see-today";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { LanguageButton, TickButton } from "./entry-buttons";
import { DayMark, MainLink, drawPeople, drawPicture, drawPractice } from "./item-parts";
import { type OnHome } from "./on-home";
import { type QueueItem } from "./queue-item";
import { useDoneWords } from "./use-done-words";
import { useStartWords } from "./use-start-words";

type EntryOf<Kind extends QueueEntry["kind"]> = Extract<QueueEntry, { kind: Kind }>;

/** By its own picture, or a sticker of what kind of thing it is. */
const KIND_STICKERS = {
  language: "globe",
  meeting: "handshake",
  news: "megaphone",
  situation: "speech bubble",
  task: "sticky note",
  training: null,
} as const;

function GivenItemLine({ item, today }: { item: TodayItem; today: Date }) {
  const t = useExtracted();
  const { dueOn, givenBy, isExcused, kind, waitsForPerson, words } = item;

  if (kind === "news" && words) {
    return words;
  }

  return waitsForPerson ? (
    t({
      description: "Under something to do at work. {name} is who confirms it was done.",
      message: "{name} says when it’s done",
      values: { name: getFirstName(waitsForPerson) },
    })
  ) : (
    <GivenLine dueOn={isExcused ? null : dueOn} givenBy={givenBy} today={today} />
  );
}

function drawGiven({
  kind,
  picture,
  who,
}: TodayItem): Pick<QueueItem, "art" | "ground" | "picture" | "state" | "subject"> {
  const sticker = KIND_STICKERS[kind];

  return who ? drawPractice(who) : drawPicture(picture ?? (sticker && getSticker(sticker)));
}

export function useGivenItem(onHome: OnHome) {
  const { company, ground, onlyLearns, today } = onHome;
  const t = useExtracted();
  const titleOf = useGivenTitle();
  const toDay = useDueWords(today);
  const toDue = useDueValues(today);
  const toStart = useStartWords();
  const toDone = useDoneWords();

  const toActions = (item: TodayItem) => {
    const next = getHref(company, item);

    if (next) {
      return <MainLink href={next}>{toStart(item.isStarted)}</MainLink>;
    }

    if (item.kind === "language" && item.language) {
      return <LanguageButton company={company} language={item.language} workId={item.id} />;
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

  const toMark = ({ dueOn, isExcused, kind }: TodayItem) => {
    if (isExcused) {
      return t({
        description: "At the end of a course's row: the person doesn't need to take it for now.",
        message: "Excused",
      });
    }

    // Among what a company waits for, somebody's own course would read as everybody's.
    if (onlyLearns || kind === "news") {
      return dueOn && <DayMark>{toDay(dueOn)}</DayMark>;
    }

    return dueOn
      ? t({
          description:
            "On a card of somebody who runs training or leads a team: this course is theirs to take. {day} is a weekday such as “Friday” or a date such as “January 15”.",
          message: "{isToday, select, yes {Yours, for today} other {Yours, by {day}}}",
          values: toDue(dueOn),
        })
      : t({
          description:
            "[their-own] On a card of somebody who runs training or leads a team: this course is theirs to take, on no given day.",
          id: "theirOwnCourse",
          message: "Yours",
        });
  };

  return (item: TodayItem): QueueItem => {
    const { id, isRequired, kind, lessons } = item;
    const drawn = drawGiven(item);
    const { subject } = drawn;
    const hasCompanyColor = subject.kind === "sticker" && !isRequired;

    return {
      ...drawn,
      actions: toActions(item),
      // A card opens the course, whose cover says what's next in it.
      href: kind === "training" ? getGivenPath(company, id) : (getHref(company, item) ?? undefined),
      key: id,
      line: <GivenItemLine item={item} today={today} />,
      mark: toMark(item),
      share: lessons && lessons.total > 0 ? lessons.done / lessons.total : undefined,
      subject: hasCompanyColor ? { ...subject, ground } : subject,
      title: titleOf(item),
    };
  };
}

/** Whom it's with, or its own picture. */
function drawStop({
  ground,
  item: { kind, picture, who: withWhom },
  who,
}: Pick<OnHome, "ground"> &
  Pick<EntryOf<"monthStop">, "item"> & { who: TodayItem["who"] }): ReturnType<typeof drawGiven> {
  if (who) {
    return drawPractice(who);
  }

  return withWhom
    ? drawPeople([toFacePerson(withWhom)], ground)
    : drawPicture(picture ?? (kind === "learn" ? null : getSticker("sticky note")), { ground });
}

export function useMonthStopItem(onHome: OnHome) {
  const { company, ground, today } = onHome;
  const toDay = useDueWords(today);
  const toStart = useStartWords();
  const toDone = useDoneWords();
  const locale = useAppLocale();

  return ({ item, open }: EntryOf<"monthStop">): QueueItem => {
    const { at, dueOn, title, workId } = item;
    const href = open && getHref(company, open);
    const isToday = dueOn && Number(dueOn) === Number(today);
    const day = isToday && at ? formatTimeOfDay({ locale, time: at }) : dueOn && toDay(dueOn);

    const drawn = drawStop({ ground, item, who: open?.who ?? null });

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
