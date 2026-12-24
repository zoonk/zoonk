"use client";

import { SchoolLink } from "@/components/app/school-link";
import { type ReadAloud } from "@zoonk/core/schools/reading/read-aloud";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  TaskActionBar,
  TaskActionLabel,
  TaskActions,
  TaskBody,
} from "@zoonk/learn/_components/task-layout";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { MomentHeader } from "@zoonk/learn/session/moment-header";
import { Button } from "@zoonk/ui/components/button";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { cn } from "@zoonk/ui/lib/utils";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReadingResult } from "./use-reading";

type Months = ReadAloud["months"];

const FULL = 100;

/** A voice that lives on the device. One that needs the network would send the word somewhere. */
function findOwnVoice(language: string): SpeechSynthesisVoice | undefined {
  return "speechSynthesis" in globalThis
    ? speechSynthesis
        .getVoices()
        .find((voice) => voice.localService && voice.lang.toLowerCase().startsWith(language))
    : undefined;
}

function sayWord(word: string, language: string) {
  const said = new SpeechSynthesisUtterance(word);
  const voice = findOwnVoice(language);

  if (voice) {
    said.voice = voice;
    said.lang = voice.lang;
    speechSynthesis.cancel();
    speechSynthesis.speak(said);
  }
}

/** The words to say once more, each said by the device when it can. */
function HardWords({ language, words }: { language: string; words: readonly string[] }) {
  const t = useExtracted();
  const isMounted = useIsMounted();
  const canSay = isMounted && "speechSynthesis" in globalThis;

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
            {canSay ? (
              <Button
                aria-label={t("Hear {word}", { word })}
                className="text-lg"
                icon={<Volume2Icon aria-hidden="true" />}
                lang={language}
                onClick={() => sayWord(word, language)}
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
              index === months.length - 1 ? "bg-info" : "bg-surface-3",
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

/** What a child hears: how fast they read, compared only with themselves, and a few words to say again. */
export function ReadingEnd({
  language,
  month,
  months,
  onAgain,
  result: { hardWords, pace },
}: {
  language: string;
  /** This one, such as 2026-12. */
  month: string;
  months: Months;
  onAgain: () => void;
  result: ReadingResult;
}) {
  const t = useExtracted();
  const growth = pace === null ? [] : toGrowth({ month, months, pace });

  const again = (
    <Button onClick={onAgain} size="xl" variant="outline">
      <TaskActionLabel>
        {t({
          description: "[button] Reads the same text aloud once more.",
          message: "Read it again",
        })}
      </TaskActionLabel>
    </Button>
  );

  const done = (
    <EnterLink href="/today" link={SchoolLink}>
      <TaskActionLabel>
        {t({
          description: "[button] Leaves a finished lesson for the Today page.",
          message: "Done",
        })}
      </TaskActionLabel>
    </EnterLink>
  );

  return (
    <>
      <TaskBody className="gap-10">
        {pace === null ? (
          <MomentHeader
            detail={t({
              description:
                "After a child read aloud and the sound wasn't clear enough. It isn't their fault.",
              message: "We couldn’t hear it well. Your teacher can listen instead.",
            })}
            title={t({
              description: "A child finished reading a text aloud.",
              message: "You read it",
            })}
          />
        ) : (
          <>
            <MomentHeader
              title={
                growth.length > 0
                  ? t("You read faster than last time")
                  : t({
                      description: "A child finished reading a text aloud.",
                      message: "You read it",
                    })
              }
            >
              <p className="flex flex-col gap-1">
                <span className="text-7xl font-bold tracking-tight tabular-nums">{pace}</span>
                <span className="text-muted-foreground text-lg">{t("words a minute")}</span>
              </p>
            </MomentHeader>
            {growth.length > 0 && <MonthBars months={growth} />}
          </>
        )}
        {hardWords.length > 0 && <HardWords language={language} words={hardWords} />}
      </TaskBody>
      <TaskActionBar>
        <TaskActions>
          {again}
          {done}
        </TaskActions>
      </TaskActionBar>
    </>
  );
}
