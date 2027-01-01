"use client";

import { SchoolLink } from "@/components/app/school-link";
import { type ReadAloud } from "@zoonk/core/schools/reading/read-aloud";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { MomentHeader } from "@zoonk/learn/session/moment-header";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useSyncExternalStore } from "react";
import { type ReadingResult } from "./use-reading";

type Months = ReadAloud["months"];

const FULL = 100;

function listenForVoices(onChange: () => void): () => void {
  // Some browsers have no voices at all, and then nothing ever changes.
  const voices = "speechSynthesis" in globalThis ? speechSynthesis : new EventTarget();
  voices.addEventListener("voiceschanged", onChange);
  return () => voices.removeEventListener("voiceschanged", onChange);
}

/**
 * A voice that lives on the device, once the browser has listed them. One that needs the network would send
 * the word somewhere.
 */
function useOwnVoice(language: string): SpeechSynthesisVoice | null {
  return useSyncExternalStore(
    listenForVoices,
    () =>
      ("speechSynthesis" in globalThis &&
        speechSynthesis
          .getVoices()
          .find((voice) => voice.localService && voice.lang.toLowerCase().startsWith(language))) ||
      null,
    () => null,
  );
}

function sayWord(word: string, voice: SpeechSynthesisVoice) {
  const said = new SpeechSynthesisUtterance(word);
  said.voice = voice;
  said.lang = voice.lang;
  speechSynthesis.cancel();
  speechSynthesis.speak(said);
}

/** The words to say once more, each said by the device when it can. */
function HardWords({ language, words }: { language: string; words: readonly string[] }) {
  const t = useExtracted();
  const voice = useOwnVoice(language);

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-semibold">
        {t({
          description: "Over a few words a child found hard while reading aloud.",
          message: "Say these again",
        })}
      </h3>
      <ul className="flex flex-wrap gap-2">
        {words.map((word) => (
          <li key={word}>
            {voice ? (
              <Button
                aria-label={t("Hear {word}", { word })}
                className="text-lg"
                icon={<Volume2Icon aria-hidden="true" />}
                lang={language}
                onClick={() => sayWord(word, voice)}
                size="xl"
                variant="secondary"
              >
                {word}
              </Button>
            ) : (
              <span
                className="bg-muted inline-flex h-12 items-center rounded-xl px-5 text-lg"
                lang={language}
              >
                {word}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Their own months side by side. It's drawn only when they grew, so it's never a drop. */
function MonthBars({ months }: { months: Months }) {
  const locale = useAppLocale();
  const most = Math.max(...months.map(({ pace }) => pace));

  return (
    <ul className="flex h-52 items-end gap-3">
      {months.map(({ month, pace }, index) => (
        <li className="flex h-full min-w-0 flex-1 flex-col justify-end gap-3" key={month}>
          <span
            aria-hidden="true"
            className={cn(
              "rounded-xl forced-color-adjust-none",
              index === months.length - 1 ? "bg-success" : "bg-surface-3",
            )}
            style={{ height: `${(pace / most) * FULL}%` }}
          />
          <span className="text-muted-foreground text-center font-mono text-sm">
            {formatIsoDate({
              isoDate: `${month}-01`,
              locale,
              role: "rowMonth",
              today: `${month}-01`,
            })}
            <span className="sr-only">{`: ${pace}`}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The months to draw, today's among them, or none while there's no growth to show. */
function toGrowth({
  month,
  months,
  pace,
}: {
  month: string;
  months: Months;
  pace: number;
}): Months {
  const earlier = months.filter((one) => one.month !== month);
  const before = earlier.at(-1);
  return before && pace > before.pace ? [...earlier, { month, pace }] : [];
}

/** What comes after: the same text once more, or back to their day. */
export function EndActions({ onAgain }: { onAgain: (() => void) | null }) {
  const t = useExtracted();

  return (
    <TaskActions>
      {onAgain && (
        <Button onClick={onAgain} size="xl" variant="outline">
          <TaskActionLabel>
            {t({
              description: "[aloud] Reads the same text aloud once more.",
              id: "readAloudAgain",
              message: "Read it again",
            })}
          </TaskActionLabel>
        </Button>
      )}
      <EnterLink href="/today" link={SchoolLink}>
        <TaskActionLabel>
          {t({
            description: "[button] Leaves a finished lesson for the Today page.",
            message: "Done",
          })}
        </TaskActionLabel>
      </EnterLink>
    </TaskActions>
  );
}

/** "November", to stand inside a sentence. */
function nameMonth({ locale, month }: { locale: string; month: string }): string {
  return formatIsoDate({
    isoDate: `${month}-01`,
    locale,
    role: "sentenceMonth",
    today: `${month}-01`,
  });
}

/** What a child hears: how fast they read, compared only with themselves, and a few words to say again. */
export function ReadingEnd({
  language,
  month,
  months,
  result: { hardWords, pace },
}: {
  language: string;
  /** This one, such as 2026-12. */
  month: string;
  months: Months;
  result: ReadingResult;
}) {
  const t = useExtracted();
  const growth = pace === null ? [] : toGrowth({ month, months, pace });

  const locale = useAppLocale();
  const [, before] = growth.toReversed();

  const readIt = t({
    description: "A child finished reading a text aloud.",
    message: "You read it",
  });

  return (
    <div className="flex flex-col gap-10">
      {pace === null ? (
        <MomentHeader
          detail={t({
            description:
              "After a child read aloud and the sound wasn't clear enough. It isn't their fault.",
            message: "We couldn’t hear it well. Your teacher can listen instead.",
          })}
          title={readIt}
        />
      ) : (
        <MomentHeader
          title={
            before
              ? t({
                  description:
                    "A child read aloud faster than they did in an earlier month, such as November.",
                  message: "You read faster than in {month}",
                  values: { month: nameMonth({ locale, month: before.month }) },
                })
              : readIt
          }
        >
          <p className="flex flex-col gap-1">
            <span className="text-7xl font-bold tracking-tight tabular-nums">{pace}</span>
            <span className="text-muted-foreground text-lg">{t("words a minute")}</span>
          </p>
        </MomentHeader>
      )}
      {growth.length > 0 && <MonthBars months={growth} />}
      {hardWords.length > 0 && <HardWords language={language} words={hardWords} />}
    </div>
  );
}
