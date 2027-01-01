import { showTimeOfDay } from "@/lib/school-clock";
import { type FamilyChild } from "@zoonk/core/schools/families/list-children";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { CalendarOffIcon, CircleDashedIcon, ClockIcon, HouseIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/**
 * Whether a child is at school, as a class said it, with its time: never when they came in, which nobody wrote down.
 * Nothing before their class begins.
 */
export async function TodayLine({
  timeZone,
  today: { at, isOver, state },
}: {
  timeZone: string;
  today: FamilyChild["today"];
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const time = at ? showTimeOfDay({ at, locale, timeZone }) : "";

  if (state === "unknown") {
    return null;
  }

  const here = isOver
    ? t({
        description: "To a parent in the evening, about a child a class had in the room that day.",
        message: "Was at school today",
      })
    : t({
        description: "To a parent: a class had their child in the room at {time}.",
        message: "Here at {time}",
        values: { time },
      });

  const away = isOver
    ? t({
        description: "To a parent in the evening, about a child no class had in the room that day.",
        message: "Was away today",
      })
    : t({
        description: "To a parent: a class didn't have their child in the room at {time}.",
        message: "Away at {time}",
        values: { time },
      });

  const late = isOver
    ? here
    : t({
        description: "To a parent: their child came to a class after it began, at {time}.",
        message: "Came late, here at {time}",
        values: { time },
      });

  const { icon, words } = {
    away: { icon: <HouseIcon aria-hidden="true" className="size-4" />, words: away },
    here: { icon: <DoneMark className="size-4" />, words: here },
    late: { icon: <ClockIcon aria-hidden="true" className="size-4" />, words: late },
    noClasses: {
      icon: <CalendarOffIcon aria-hidden="true" className="size-4" />,
      words: t("No classes today"),
    },
    notTaken: {
      icon: <CircleDashedIcon aria-hidden="true" className="size-4" />,
      words: t({
        description: "Classes whose attendance nobody took yet.",
        message: "No attendance yet",
      }),
    },
  }[state];

  return (
    <span className="text-muted-foreground inline-flex items-center gap-1.5 text-sm">
      <span className="shrink-0">{icon}</span>
      {words}
    </span>
  );
}
