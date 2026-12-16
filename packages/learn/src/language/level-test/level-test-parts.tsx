"use client";

import {
  type LanguageLevelTestView,
  type LevelTestRanges,
} from "@zoonk/core/language/level-test/level-test-contract";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useAudioKey } from "@zoonk/ui/hooks/use-keyboard";
import { cn } from "@zoonk/ui/lib/utils";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { formatClock } from "../../_utils/clock";
import { type usePoll } from "../../_utils/use-poll";
import {
  SpeechFailedNote,
  SpeechStatusIcon,
  useSpeechActionLabel,
} from "../../speech/speech-parts";
import { type PlaybackTime } from "../../speech/speech-player-provider";
import { type useSpokenAudio } from "../../speech/use-spoken-audio";
import { useSkillName } from "../_utils/use-skill-name";
import { LevelBar } from "../level-bar";
import { LISTENING_RATE, toHeardLengthMs } from "./level-test-phase";

type ReadyTest = Extract<LanguageLevelTestView, { status: "ready" }>;
type TestQuestion = Extract<ReadyTest["next"], { kind: "question" }>["question"];

function MessageLine({
  lengthMs,
  played,
}: {
  lengthMs: number | null;
  played: PlaybackTime | null;
}) {
  return (
    <>
      <Meter className="h-1 min-w-0 flex-1 rounded-xs">
        <MeterFill
          className="rounded-xs transition-[width] duration-200 ease-linear motion-reduce:transition-none"
          share={played && played.totalMs > 0 ? played.elapsedMs / played.totalMs : 0}
        />
      </Meter>

      {/* The length's room is kept while it isn't known yet, so the line never jumps. */}
      <span className="text-muted-foreground min-w-[4ch] text-end font-mono text-xs tabular-nums">
        {lengthMs !== null && formatClock(toHeardLengthMs(lengthMs))}
      </span>
    </>
  );
}

/** `onHeard` fires only when the message played to its end, never on a stop or a failed play. */
export function ListeningMessage({
  language,
  onHeard,
  poll,
  question,
  speech,
}: {
  language: string;
  onHeard: () => void;
  poll: ReturnType<typeof usePoll>;
  question: TestQuestion;
  speech: ReturnType<typeof useSpokenAudio>;
}) {
  const t = useExtracted();
  const [played, setPlayed] = useState(false);
  const [time, setTime] = useState<PlaybackTime | null>(null);
  const pending = question.audioPending && poll.status === "polling";
  // No recording, and none on its way or the reads stopped: the button reads the test again.
  const retryRead = !question.audio && !pending;
  const buttonState = retryRead ? { limit: null, status: "failed" as const } : speech.state;
  const { status } = buttonState;
  const playing = status === "playing";

  const label = useSpeechActionLabel(
    buttonState,
    played ? t("Play the message again") : t("Play the message"),
  );

  const play = () => {
    if (retryRead) {
      poll.restart();
      return;
    }

    if (!question.audio) {
      return;
    }

    setPlayed(true);

    speech.speak({
      onDone: onHeard,
      onTime: setTime,
      rate: LISTENING_RATE,
      segments: [{ audioUrl: question.audio.url, text: null }],
    });
  };

  const toggle = status === "loading" || playing ? speech.cancel : play;

  const audioKey = useAudioKey(() => (pending ? false : toggle()));

  return (
    <div className="flex flex-col gap-3" data-slot="listening-message">
      <div className="flex min-h-11 items-center gap-3">
        <Button
          aria-busy={status === "loading" || pending}
          disabled={pending}
          focusableWhenDisabled
          onClick={toggle}
          size="icon-lg"
          type="button"
          {...audioKey}
        >
          {pending ? (
            <Spinner aria-hidden="true" />
          ) : (
            <SpeechStatusIcon idle={<PlayIcon aria-hidden="true" />} state={buttonState} />
          )}
          <span className="sr-only">{label}</span>
        </Button>

        {pending ? (
          <p className="text-muted-foreground min-w-0 flex-1 text-sm" role="status">
            {t("The voice message is on its way…")}
          </p>
        ) : (
          <MessageLine
            lengthMs={question.audio?.durationMs ?? time?.totalMs ?? null}
            played={playing ? time : null}
          />
        )}
      </div>

      {/* The row's button is the retry, so the note brings no second one. */}
      {buttonState.status === "failed" && (
        <SpeechFailedNote language={language} limit={buttonState.limit} />
      )}
    </div>
  );
}

/** "B1–B2": the levels a skill's answers place it between, never one level it can't promise. */
function formatLevelRange(range: { high: string; low: string }): string {
  return range.low === range.high ? range.low : `${range.low}–${range.high}`;
}

export function useLevelRangeFacts() {
  const t = useExtracted();

  return (ranges: LevelTestRanges): string[] => {
    const { listening: listeningRange, reading: readingRange } = ranges;
    const reading = readingRange && formatLevelRange(readingRange);
    const listening = listeningRange && formatLevelRange(listeningRange);

    return [
      reading &&
        t({
          description: "A CEFR level range the test found for reading, such as “B1–B2”.",
          message: "Reading {range}",
          values: { range: reading },
        }),
      listening &&
        t({
          description: "A CEFR level range the test found for listening, such as “B1–B2”.",
          message: "Listening {range}",
          values: { range: listening },
        }),
    ].filter((fact) => typeof fact === "string");
  };
}

const RANGE_SKILLS = ["reading", "listening"] as const;

export function useLevelLabel() {
  const t = useExtracted();

  const names = {
    A1: t("Beginner"),
    A2: t("Elementary"),
    B1: t("Intermediate"),
    B2: t("Upper intermediate"),
    C1: t("Advanced"),
    C2: t("Proficient"),
  };

  return (level: keyof typeof names) => `${level} (${names[level]})`;
}

export function LevelRanges({
  ranges,
  startLevel,
  startingSkill,
}: {
  ranges: LevelTestRanges;
  startLevel?: string;
  startingSkill?: "reading" | "listening";
}) {
  const t = useExtracted();
  const skillName = useSkillName();
  const label = useLevelLabel();

  function startDescription(skill: (typeof RANGE_SKILLS)[number]) {
    return skill === "reading"
      ? t("Your reading answers set the starting level.")
      : t("Your listening answers set the starting level.");
  }

  return (
    <dl>
      {RANGE_SKILLS.map((skill) => {
        const range = ranges[skill];

        const description =
          range &&
          (range.low === range.high
            ? label(range.low)
            : t("{low} to {high}", { high: label(range.high), low: label(range.low) }));

        return (
          <div className="flex flex-col gap-1 py-3" key={skill}>
            <dt className="text-muted-foreground text-sm">{skillName(skill)}</dt>
            <dd className="flex flex-col gap-2 font-medium text-pretty">
              {description ?? t("Not tested yet")}
              {range && (
                <LevelBar range={range} start={skill === startingSkill ? startLevel : undefined} />
              )}
              {range && skill === startingSkill && (
                <span className="sr-only">{startDescription(skill)}</span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function SavedLevelRanges({ ranges }: { ranges: LevelTestRanges }) {
  const t = useExtracted();
  const skillName = useSkillName();

  return (
    <ul className="border-border col-span-full grid grid-cols-subgrid items-center not-last:border-b">
      {RANGE_SKILLS.map((skill) => {
        const range = ranges[skill];

        return (
          <li
            key={skill}
            className="border-border col-span-full grid min-h-11 grid-cols-subgrid items-center gap-y-1.5 border-t py-2.5 first:border-t-0"
          >
            <span className="text-sm font-medium @max-[21rem]/levels:col-span-full">
              {skillName(skill)}
            </span>
            <LevelBar range={range} />
            <span
              className={cn(
                "text-end text-xs whitespace-nowrap tabular-nums",
                range ? "font-mono font-medium" : "text-muted-foreground",
              )}
            >
              {range ? formatLevelRange(range) : t("Not tested yet")}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
