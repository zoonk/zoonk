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
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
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
type LevelView = ReadyTest["levels"][number];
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

/**
 * What follows the rows in their group (what the test skipped) is about every row, so a hairline
 * closes the rows over it: right under the last row, it would read as that row's own line.
 */
function LevelRows({ children }: { children: React.ReactNode }) {
  return (
    <ul className="border-border grid grid-cols-[auto_1fr_auto] items-center gap-x-4 not-last:border-b">
      {children}
    </ul>
  );
}

function LevelRow({
  bar,
  label,
  muted = false,
  skill,
}: {
  bar: React.ReactNode;
  label: string;
  muted?: boolean;
  skill: LevelView["skill"];
}) {
  const skillName = useSkillName();

  return (
    <li className="border-border col-span-3 grid min-h-11 grid-cols-subgrid items-center border-t py-2.5 first:border-t-0">
      <span className="text-sm font-medium">{skillName(skill)}</span>
      {bar}
      <span
        className={cn(
          "text-end text-xs whitespace-nowrap tabular-nums",
          muted ? "text-muted-foreground" : "font-mono font-medium",
        )}
      >
        {label}
      </span>
    </li>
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

const NO_BANDS = { high: -1, low: -1 };

/** Both skills, always: one the test didn't finish says so instead of showing a level. */
export function LevelRanges({ ranges }: { ranges: LevelTestRanges }) {
  const t = useExtracted();

  return (
    <LevelRows>
      {RANGE_SKILLS.map((skill) => {
        const range = ranges[skill];

        return (
          <LevelRow
            bar={
              <LevelBar
                range={
                  range
                    ? { high: CEFR_LEVELS.indexOf(range.high), low: CEFR_LEVELS.indexOf(range.low) }
                    : NO_BANDS
                }
              />
            }
            key={skill}
            label={range ? formatLevelRange(range) : t("Not tested yet")}
            muted={!range}
            skill={skill}
          />
        );
      })}
    </LevelRows>
  );
}
