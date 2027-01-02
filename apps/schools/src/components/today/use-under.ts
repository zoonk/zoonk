import { type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatClockTime } from "@zoonk/utils/date-format";
import { capitalizeFirst } from "@zoonk/utils/string";
import { useExtracted } from "next-intl";

/** On which day and at what time, for a class that isn't on. */
export function useWhen() {
  const t = useExtracted();
  const locale = useAppLocale();

  return ({ day, name, starts }: { day?: string; name: string; starts: string | null }) => {
    const time = starts && formatClockTime({ locale, time: starts });

    if (!name) {
      return capitalizeFirst([day, time].filter(Boolean).join(" "));
    }

    if (day && time) {
      return t({
        description:
          "[date-and-time] A class with the day and the time it's next, such as “7B, Monday at 9:00”. {day} is written for the middle of a line.",
        message: "{name}, {day} at {time}",
        values: { day, name, time },
      });
    }

    return [name, day ?? time].filter(Boolean).join(", ");
  };
}

/** Under what a class is about: which one it is. With nothing said of that, the class is the title and its subject goes here. */
export function pickUnder({
  name,
  subject,
  topic,
}: {
  name: string;
  subject: string | null;
  topic: string | undefined;
}): string {
  if (topic) {
    return name;
  }

  return name === subject ? "" : (subject ?? "");
}

/** The same, with when or what its last one left written. */
export function useUnder() {
  const locale = useAppLocale();
  const showWhen = useWhen();

  return ({
    isOn,
    meeting: { languages, note, starts, subjectName },
    name,
    topic,
  }: {
    isOn: boolean;
    meeting: Pick<TodayMeeting, "languages" | "note" | "starts" | "subjectName">;
    name: string;
    topic: string | undefined;
  }): string => {
    const subject = subjectName && readName({ language: locale, languages, name: subjectName });
    const under = pickUnder({ name, subject, topic });

    return isOn
      ? [under, note && `“${note}”`].filter(Boolean).join(", ")
      : showWhen({ name: under, starts });
  };
}
