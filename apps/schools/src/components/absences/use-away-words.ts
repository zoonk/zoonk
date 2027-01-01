import { showPastDay, showTimeOfDay } from "@/lib/school-clock";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

/** "6A, away at 8:00": the class a child is away from, and since when. */
export function useAwayWords({ timeZone, today }: { timeZone: string; today: string }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return ({
    className,
    day,
    lastSeenAt,
    story,
  }: Pick<WaitingAbsence, "className" | "day" | "lastSeenAt" | "story">): string => {
    const away = story.find(({ step }) => step === "away");

    const join = (words: string) => [className, words].filter(Boolean).join(", ");

    if (day < today) {
      return join(
        t({
          description: "After a class's name: a child missed that day.",
          message: "away on {day}",
          values: { day: showPastDay({ day, locale, today }) },
        }),
      );
    }

    if (lastSeenAt) {
      return join(
        t({
          description:
            "After a class's name: a child was at school this morning and then wasn't in class anymore.",
          message: "last here at {time}",
          values: { time: showTimeOfDay({ at: lastSeenAt, locale, timeZone }) },
        }),
      );
    }

    return join(
      away
        ? t({
            description: "After a class's name: when it said a child is away.",
            message: "away at {time}",
            values: { time: showTimeOfDay({ at: away.at, locale, timeZone }) },
          })
        : t({ description: "After a class's name: a child isn't at school.", message: "away" }),
    );
  };
}
