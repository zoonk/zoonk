"use client";

import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useTellSent } from "../hears/use-tell-sent";
import { useNames } from "../people/use-names";
import { useChange } from "../use-change";
import { useRequestId } from "../use-request-id";
import { giveAction, giveByLinkAction, sendToChatAction } from "./give-actions";
import { type Giving, LINK_PEOPLE } from "./giving";
import { type Preview, getStarting } from "./use-preview";

function useRefusals(): Record<string, string> {
  const t = useExtracted();

  return {
    dayPassed: t({
      description: "Somebody gave a course by a day in the past.",
      message: "That day has passed. Pick another one.",
    }),
    noPlan: t({
      description: "A company with no plan can't give anything to its people.",
      message: "Your company needs a plan before it gives anything to a team.",
    }),
    nobody: t({
      description: "Somebody gave a course to nobody.",
      message: "Nobody is there yet. Copy a link to bring them in.",
    }),
    notReady: t({
      description: "A course or practice isn't approved yet.",
      message: "Somebody has to say yes to it first.",
    }),
    notTested: t({
      description:
        "A conversation to practice, or a course with one, can't be given until our test of it passed.",
      message: "Its practice has to pass its test first.",
    }),
    openPoints: t({
      description:
        "Why a course can't be given now: its document changed, or a question about it has no answer yet.",
      message: "Something in it has to be decided first. Open the course to see it.",
    }),
    unwritten: t("Some lessons aren’t ready yet."),
  };
}

/** Whoever had it isn't counted again. */
export function useGiveIt({
  arriving,
  company,
  onDone,
  preview,
  waiting,
}: {
  /** Whoever isn't in yet, and gets it as they come. */
  arriving: number;
  company: string;
  onDone: () => void;
  /** Null while they're counted. */
  preview: Preview | null;
  /** Whoever gets it once it's written in their language. */
  waiting: number;
}) {
  const t = useExtracted();
  const refusals = useRefusals();
  const { change, pending } = useChange();
  const { change: changeLink, pending: isLinking } = useChange();
  const { toRequestId } = useRequestId();
  const tellSent = useTellSent(company);
  const toNames = useNames();
  const formatDate = useFormatIsoDate();
  const [link, setLink] = useState<string | null>(null);
  const toInput = (giving: Giving): Giving => ({ ...giving, requestId: toRequestId(giving) });

  /** Whoever starts on a day ahead has it that day. Null when that's nobody. */
  const toStarting = (): string | null => {
    const starting = getStarting(preview);
    const days = new Set(starting.map(({ firstDay }) => toIsoDay(firstDay)));
    const [day] = days;
    const names = toNames(starting.map(({ name }) => name));

    if (!day) {
      return null;
    }

    return days.size === 1
      ? t({
          description:
            "A course was just given to somebody who hasn't started yet. {names} is one name or more, and {day} a date, such as January 4.",
          message:
            "{count, plural, one {{names} gets it on {day}} other {{names} get it on {day}}}",
          values: { count: starting.length, day: formatDate(day, "sentence"), names },
        })
      : t({
          description:
            "A course was just given to people who haven't started yet, each on another day. {names} is their names.",
          message: "{names} get it the day each of them starts",
          values: { names },
        });
  };

  const toWords = ({ isGoing, people }: { isGoing: boolean; people: number }): string => {
    const count = preview?.people ?? people;

    if (preview?.isReady === false && count > 0) {
      return t({
        description: "A course was just given whose first lessons are still being written.",
        message:
          "{count, plural, one {# person gets it once it’s ready} other {# people get it once it’s ready}}",
        values: { count },
      });
    }

    if (arriving > 0) {
      return t({
        description:
          "A course was just given to people of a company, some of whom can't log in yet: they get it once they can.",
        message: "{count, plural, one {# person gets it} other {# people get it}}",
        values: { count: count + arriving },
      });
    }

    return isGoing
      ? t({
          description: "A course was just given to a very large group. It takes a few minutes.",
          message: "{count, plural, one {On its way to # person} other {On its way to # people}}",
          values: { count },
        })
      : t(
          "{count, plural, =0 {Whoever joins gets it} one {Given to # person} other {Given to # people}}",
          { count: Math.max(0, count - waiting) },
        );
  };

  const giveIt = (giving: Giving) =>
    change(() => giveAction({ company, input: toInput(giving) }), {
      onReady: (given) => {
        const starting = toStarting();

        if (starting && preview?.people === 0) {
          showSuccessToast(starting);
          onDone();
          return;
        }

        const hears = preview?.hears;
        // Whoever gets it once it's there hears of it then, and nobody hears of a class before it's taught.
        if (hears && hears.people > 0 && preview.isReady && !given.isGoing) {
          tellSent(toWords(given), hears);
        } else {
          showSuccessToast(toWords(given));
        }

        onDone();
      },
      refusals,
    });

  const giveByLink = (giving: Giving) =>
    changeLink(() => giveByLinkAction({ company, input: toInput(giving) }), {
      onReady: ({ path }) => setLink(path),
      refusals,
    });

  /** Nobody else is there, so whoever comes by the link gets it, and whoever sent it doesn't. */
  const sendToChat = (giving: Giving) => {
    const { by, what } = giving;

    if (what.kind !== "situation" && what.kind !== "training") {
      giveByLink({ ...giving, to: { kind: "everyone" }, whoeverJoins: true });
      return;
    }

    changeLink(
      () =>
        sendToChatAction({
          company,
          input: {
            by,
            maxPeople: LINK_PEOPLE,
            teamName: t({
              description:
                "The name a small company's one team gets when its owner sends the first link to a group chat.",
              message: "Team",
            }),
            what,
          },
        }),
      { onReady: ({ path }) => setLink(path), refusals },
    );
  };

  return { giveByLink, giveIt, isLinking, link, pending, sendToChat };
}
