"use client";

import { getAnswerFilePath } from "@/lib/family-paths";
import { showTimeOfDay } from "@/lib/school-clock";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { TheirFile } from "../messages/their-file";

type Heard = WaitingAbsence["heard"][number];

export function useChoiceNames(): Record<NonNullable<Heard["choice"]>, string> {
  const t = useExtracted();

  return {
    later: t({ description: "A family said their child comes later.", message: "Coming later" }),
    other: t({ description: "Why a child won't be at school.", message: "Something else" }),
    sick: t({ description: "Why a child won't be at school.", message: "Sick" }),
    unknown: t({
      description: "What a family tapped when the school asked where their child is.",
      message: "Didn’t know",
    }),
  };
}

/** What the family said, each time with who and when. */
export function FamilySaid({
  heard,
  mayOpenFiles,
  timeZone,
  today,
}: {
  heard: readonly Heard[];
  mayOpenFiles: boolean;
  timeZone: string;
  today: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const choices = useChoiceNames();

  return (
    <ul className="flex flex-col gap-3">
      {heard.map(
        ({ at, choice, deliveryId, file, hasVoice, isUnsure, name, step, until, words }, index) => (
          <li className="bg-kind-review/15 flex flex-col gap-1.5 rounded-xl p-5" key={step}>
            {choice && (
              <span className="text-lg font-semibold">
                {until
                  ? t({
                      description:
                        'Why a child won\'t be at school, and the last day of it, such as "Sick until Friday".',
                      message: "{why} until {day}",
                      values: {
                        day: formatIsoDate({ isoDate: until, locale, today, weekday: true }),
                        why: choices[choice],
                      },
                    })
                  : choices[choice]}
              </span>
            )}
            {words && (
              <blockquote className="text-lg font-semibold wrap-anywhere">{words}</blockquote>
            )}
            {hasVoice && deliveryId && (
              // oxlint-disable-next-line jsx-a11y/media-has-caption -- Somebody hears it because nobody could write it down.
              <audio
                aria-label={t("Their voice")}
                className="w-full max-w-md"
                controls
                preload="none"
                src={getAnswerFilePath(deliveryId, `voice-${step}`)}
              />
            )}
            {file && deliveryId && (
              <TheirFile
                deliveryId={deliveryId}
                mayOpen={mayOpenFiles}
                name={file}
                number={heard.slice(0, index + 1).filter((one) => one.file).length}
              />
            )}
            <span className="text-muted-foreground text-sm">
              {[
                name,
                showTimeOfDay({ at, locale, timeZone }),
                isUnsure &&
                  t({
                    description:
                      "Beside words a family texted while their child was away, when nobody can tell what they're about.",
                    message: "May be about something else",
                  }),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </li>
        ),
      )}
    </ul>
  );
}
