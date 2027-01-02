import { useDateWords } from "@/components/given/day";
import { getCompanyPath } from "@/lib/company-paths";
import { getGivenPath, getPracticePath, getReturnsPath } from "@/lib/learn-paths";
import { type QueueEntry } from "@zoonk/core/teams/today/order-queue";
import { type seeToday } from "@zoonk/core/teams/today/see-today";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { MainLink, drawPicture, drawPractice } from "./item-parts";
import { type OnHome } from "./on-home";
import { type QueueItem } from "./queue-item";
import { useStartWords } from "./use-start-words";

type EntryOf<Kind extends QueueEntry["kind"]> = Extract<QueueEntry, { kind: Kind }>;

/** What of a conversation comes back, or is asked for. */
export function usePracticeItems({ company }: OnHome) {
  const t = useExtracted();
  const toStart = useStartWords();

  return {
    someoneNew: (practice: EntryOf<"someoneNew">["practice"]): QueueItem => {
      const { picture, situationId, title, who } = practice;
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
    },
    toShow: (ask: EntryOf<"toShow">["ask"]): QueueItem => {
      const { runId, runs, situationId, title, to, who, workId } = ask;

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
    },
  };
}

/** What's about them and nobody's course. */
export function useOwnItems({ company, ground, today }: OnHome) {
  const t = useExtracted();
  const toDate = useDateWords(today);
  const toStart = useStartWords();

  return {
    lastDay: (day: Date): QueueItem => {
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
        title: t("Your last day is {day}", { day: toDate(toIsoDay(day)) }),
      };
    },
    nowOwns: (wasLeavingOn: Date | null): QueueItem => {
      const href = getCompanyPath(company, "/settings/billing");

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
    },
    returns: (count: number): QueueItem => {
      const href = getReturnsPath(company);

      return {
        ...drawPicture(getSticker("puzzle piece")),
        actions: <MainLink href={href}>{toStart(false)}</MainLink>,
        href,
        key: "returns",
        title: t({
          description: "Row that opens questions somebody got wrong on an earlier day.",
          message: "{count, plural, one {# question} other {# questions}} to see again",
          values: { count },
        }),
      };
    },
  };
}

type Finished = z.output<typeof seeToday.output>["finished"][number];

/** What they did, which can be opened again. */
export function toFinishedItem(
  company: string,
  { id, kind, picture, title, who }: Finished,
): QueueItem {
  return {
    ...(who ? drawPractice(who) : drawPicture(picture)),
    actions: null,
    href: kind === "training" ? getGivenPath(company, id) : getCompanyPath(company, "/practice"),
    key: `finished:${id}`,
    state: "done",
    title,
  };
}
