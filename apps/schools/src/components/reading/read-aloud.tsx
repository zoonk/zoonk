"use client";

import { SchoolLink } from "@/components/app/school-link";
import { listTextWords } from "@zoonk/core/schools/reading/follow-reading";
import { type ReadAloud as Task } from "@zoonk/core/schools/reading/read-aloud";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { LevelTrack } from "@zoonk/learn/speech/record-cue";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { MicIcon, SquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { TaskHeaderEnd } from "../safety/raised-hand";
import { EndActions, ReadingEnd } from "./reading-result";
import { TextToRead } from "./text-to-read";
import { type ReadingResult, type ReadingStep, useCanReadAloud, useReading } from "./use-reading";

const FULL = 100;
const LINES_AHEAD = 0.55;

/** What went wrong, in words a child can act on. Nothing while all is well. */
function useTrouble(step: ReadingStep): string | null {
  const t = useExtracted();

  const words: Partial<Record<ReadingStep, string>> = {
    blocked: t("The microphone is off for this page"),
    enough: t({
      description: "A child has read the same text aloud many times today.",
      message: "That’s a lot of reading. Rest your voice.",
    }),
    failed: t("That didn’t get through. Read it again."),
  };

  return words[step] ?? null;
}

/** Keeps the word they're on in the upper half of the screen, so nobody has to scroll while reading. */
function useFollow(at: number, isReading: boolean) {
  useEffect(() => {
    const word = isReading && document.querySelector(`[data-word="${at}"]`);

    if (!word) {
      return;
    }

    const { bottom } = word.getBoundingClientRect();
    const line = globalThis.innerHeight * LINES_AHEAD;

    if (bottom > line) {
      const isStill = globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
      globalThis.scrollBy({ behavior: isStill ? "auto" : "smooth", top: bottom - line / 2 });
    }
  }, [at, isReading]);
}

/** Only for reading to a person: the school or the family said no, or this device can't listen. */
function ReadToTeacher() {
  const t = useExtracted();

  return (
    <TaskActions>
      <p className="text-base font-medium">
        {t({
          description: "A child reads a text aloud to a person instead of the device.",
          message: "Read this to your teacher",
        })}
      </p>
      <EnterLink href="/today" link={SchoolLink}>
        <TaskActionLabel>{t("Today")}</TaskActionLabel>
      </EnterLink>
    </TaskActions>
  );
}

/** Starts, shows it's being heard, and ends. */
function ReadingActions({
  reading: { readLevel, start, step, stop },
}: {
  reading: ReturnType<typeof useReading>;
}) {
  const t = useExtracted();

  if (step === "reading" || step === "ending") {
    return (
      <div className="flex w-full flex-col gap-3 lg:flex-row lg:items-center lg:gap-6">
        <LevelTrack live={step === "reading"} readLevel={readLevel} />
        {/* oxlint-disable-next-line zoonk/main-action-in-bar -- `TaskFrame` draws this in its bar. */}
        <EnterButton busy={step === "ending"} className="w-full lg:w-auto" onClick={stop}>
          <SquareIcon aria-hidden="true" className="fill-current" />
          <TaskActionLabel>
            {t({ description: "[button] A child is done reading aloud.", message: "I’m done" })}
          </TaskActionLabel>
        </EnterButton>
      </div>
    );
  }

  return (
    <TaskActions>
      <EnterButton
        busy={step === "acquiring"}
        disabled={step === "enough"}
        onClick={() => void start()}
      >
        <MicIcon aria-hidden="true" />
        <TaskActionLabel>
          {t({
            description: "[button] Turns the microphone on for a child to read aloud.",
            message: "Read aloud",
          })}
        </TaskActionLabel>
      </EnterButton>
    </TaskActions>
  );
}

/** A text a teacher gave to read aloud: read, then how it went. */
export function ReadAloud({ assignmentId, task }: { assignmentId: string; task: Task }) {
  const t = useExtracted();
  const router = useRouter();
  const canRead = useCanReadAloud();
  const [result, setResult] = useState<ReadingResult | null>(task.isDone ? task.result : null);
  const { language, months, text, title } = task;
  const words = useMemo(() => listTextWords(text).length, [text]);
  const reading = useReading({ assignmentId, onDone: setResult, words });
  const { at, step } = reading;
  const isReading = step === "reading" || step === "ending";
  const trouble = useTrouble(step);
  const canListen = task.canListen && canRead && task.isYearOpen;

  useFollow(at, step === "reading");

  // The page itself then asks who's here.
  useEffect(() => {
    if (step === "signedOut") {
      router.refresh();
    }
  }, [router, step]);

  // Reading begins at the first line, and how it went at its own.
  useEffect(() => {
    if (result || step === "reading") {
      globalThis.scrollTo({ top: 0 });
    }
  }, [result, step]);

  if (result) {
    return (
      <TaskFrame
        exitHref="/today"
        footer={<EndActions onAgain={canListen ? () => setResult(null) : null} />}
        headerEnd={<TaskHeaderEnd />}
        headerTitle={<h1>{title}</h1>}
      >
        <ReadingEnd language={language} month={task.thisMonth} months={months} result={result} />
      </TaskFrame>
    );
  }

  return (
    <TaskFrame
      exitHref="/today"
      footer={canListen ? <ReadingActions reading={reading} /> : <ReadToTeacher />}
      footerNote={
        trouble && (
          <p className="font-medium" role="alert">
            {trouble}
          </p>
        )
      }
      headerEnd={<TaskHeaderEnd />}
      headerTitle={<h1>{title}</h1>}
      progress={
        isReading
          ? {
              label: t({
                description: "How much of a text a child has read aloud so far.",
                message: "Read so far",
              }),
              value: (at / words) * FULL,
            }
          : undefined
      }
    >
      <div className="flex flex-col gap-6" lang={language}>
        <TextToRead at={isReading ? at : null} text={text} />
        {task.author && <p className="text-muted-foreground text-sm">{task.author}</p>}
      </div>
    </TaskFrame>
  );
}
