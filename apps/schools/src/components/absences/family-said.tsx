"use client";

import { getAnswerFilePath } from "@/lib/family-paths";
import { showTimeOfDay } from "@/lib/school-clock";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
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

/**
 * What the family said, each time with who and when. What came while somebody was answering is brought to them, so they
 * read it before they press again.
 */
export function FamilySaid({
  from = 0,
  heard,
  mayOpenFiles,
  missedFrom = null,
  timeZone,
  today,
}: {
  /** Leaves out what was said before this step. */
  from?: number;
  heard: readonly Heard[];
  mayOpenFiles: boolean;
  /** The first step they hadn't seen when they answered. */
  missedFrom?: number | null;
  timeZone: string;
  today: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const choices = useChoiceNames();
  const missedRef = useRef<HTMLLIElement>(null);

  const shown = heard.filter(({ step }) => step >= from);
  const missed = missedFrom === null ? undefined : heard.find(({ step }) => step >= missedFrom);
  const missedStep = missed?.step;

  useEffect(() => {
    if (missedStep !== undefined) {
      missedRef.current?.focus({ preventScroll: true });
      missedRef.current?.scrollIntoView({ block: "center" });
    }
  }, [missedStep]);

  return (
    <ul className="flex flex-col gap-3">
      {shown.map(
        ({ at, choice, deliveryId, file, hasVoice, isUnsure, name, step, until, words }) => (
          <li
            className="bg-kind-review/15 focus:ring-ring/50 flex flex-col gap-1.5 rounded-xl p-5 outline-none focus:ring-[3px]"
            key={step}
            ref={step === missedStep ? missedRef : undefined}
            tabIndex={-1}
          >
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
                number={heard.filter((one) => one.file && one.step <= step).length}
              />
            )}
            <span className="text-muted-foreground text-sm">
              <FactSegments
                facts={[
                  name,
                  showTimeOfDay({ at, locale, timeZone }),
                  isUnsure &&
                    t({
                      description:
                        "Beside words a family texted while their child was away, when nobody can tell what they're about.",
                      message: "May be about something else",
                    }),
                ]}
              />
            </span>
          </li>
        ),
      )}
    </ul>
  );
}
