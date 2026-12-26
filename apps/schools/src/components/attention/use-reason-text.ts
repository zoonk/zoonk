"use client";

import { type TalkReason, type TalkRow } from "@zoonk/core/schools/attention/see-to-talk";
import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted, useFormatter } from "next-intl";
import { useMarkText } from "../marks/mark-text";

/** To name the days of the week from. */
const A_SUNDAY = "2023-01-01";

/** What was seen, in numbers anyone can check on the student's own page. Never what it might mean. */
export function useReasonText(languages: string[]) {
  const t = useExtracted();
  const locale = useAppLocale();
  const format = useFormatter();
  const formatShare = useFormatShare();
  const toText = useMarkText();

  return (reason: TalkReason, scale: TalkRow["scale"]): string => {
    switch (reason.is) {
      case "awayOften":
        return t({
          description: "What was seen of a student: how many of the last school days they missed.",
          message: "Away {away, number} of the last {of, number} days",
          values: { away: reason.away, of: reason.of },
        });
      case "awayWeekday":
        return t({
          description:
            "What was seen of a student who misses one day of the week. {weekday} is its name, such as Monday.",
          message: "{weekday}: away {away, number} of the last {of, number}",
          values: {
            away: reason.away,
            of: reason.of,
            weekday: formatIsoDate({
              isoDate: addIsoDays({ day: A_SUNDAY, days: reason.weekday }),
              locale,
              role: "weekday",
              today: A_SUNDAY,
            }),
          },
        });
      case "marksFell":
        return format.list(
          reason.falls.map(({ marks, subject }) => {
            const name = readName({ language: locale, languages, name: subject });

            return marks
              ? t({
                  description:
                    "What was seen of a student's marks in one subject, such as 'Math fell from 9 to 5.9'.",
                  message: "{subject} fell from {from} to {to}",
                  values: {
                    from: toText(scale, marks.from),
                    subject: name,
                    to: toText(scale, marks.to),
                  },
                })
              : t({
                  description:
                    "A student's marks in one subject got worse. The marks aren't shown.",
                  message: "{subject} fell",
                  values: { subject: name },
                });
          }),
        );
      case "nearMinimum":
        return reason.standing === "close"
          ? t({
              description:
                "A student is close to missing more than the law allows. {least} is the least attendance, such as 75%.",
              message:
                "{count, plural, one {# absence} other {# absences}}. The law asks for {least} attendance",
              values: { count: reason.missed, least: formatShare(reason.least) },
            })
          : t({
              description:
                "A student missed more than the law allows. {least} is the least attendance, such as 75%.",
              message:
                "{count, plural, one {# absence} other {# absences}}, more than the law allows with {least} attendance",
              values: { count: reason.missed, least: formatShare(reason.least) },
            });
      case "notHandedIn":
        return t({
          description: "What was seen of a student: work that was due and never came.",
          message: "{count, plural, one {# thing} other {# things}} not handed in",
          values: { count: reason.count },
        });
      case "said":
        return [`“${reason.words}”`, reason.by].filter(Boolean).join(" ");
      default:
        return reason satisfies never;
    }
  };
}
