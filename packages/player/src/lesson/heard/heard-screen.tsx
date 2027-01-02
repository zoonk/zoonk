"use client";

import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { AnswerOption, AnswerOptionGroup } from "@zoonk/learn/_components/answer-option";
import { type AnswerOptionResult } from "@zoonk/learn/_components/answer-tone";
import {
  DRAWN_PICTURE_SIZE,
  PICTURE_BOX_CLASS,
  pictureBoxStyle,
} from "@zoonk/learn/_components/picture-box";
import { Button } from "@zoonk/ui/components/button";
import { useAudioKey, useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, Volume2Icon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PlayerContentFrame } from "../../components/step-layouts";
import { useIsOnBoard } from "../board-beat";
import { type PlayableStepImage } from "../lesson-player-types";
import { CountedThings } from "./counted-things";
import { HeardPicture } from "./heard-picture";
import { type HeardStep } from "./heard-step";
import { type HeardVoice } from "./use-heard-voice";

type HeardOption = Extract<HeardStep, { kind: "check" }>["content"]["options"][number];

const CLEAR = { backgroundColor: "transparent" };
const COLUMNS: Record<number, string> = { 2: "grid-cols-2", 3: "grid-cols-3" };

/** A picture gives up height first, so nothing on the screen is under the bar. */
const ALONE =
  "[--picture-max-h:min(52dvh,26rem)] max-sm:[--picture-max-h:clamp(9rem,calc(100dvh_-_24rem),52dvh)]";

const ASKED_ABOUT =
  "[--picture-max-h:min(34dvh,16rem)] max-sm:[--picture-max-h:clamp(7rem,calc(100dvh_-_30rem),34dvh)]";

const ANSWER =
  "[--picture-max-h:13rem] max-sm:[--picture-max-h:10rem] [@media(max-height:30rem)]:[--picture-max-h:7rem]";
/** A phone on its side has no height for one over the other. */
const SIDEWAYS = "[@media(max-height:30rem)]:flex-row [@media(max-height:30rem)]:gap-6";

const PICTURE_SIDEWAYS =
  "[@media(max-height:30rem)]:w-auto [@media(max-height:30rem)]:max-w-[45%] [@media(max-height:30rem)]:[--picture-max-h:52dvh]";

/** Written on the glyph, since a button sizes its own from the app's stylesheet and only a child's is this large. */
const SPEAKER_SIZE = { height: "2.25rem", width: "2.25rem" };

/**
 * Says it again, as large as a small hand needs. While a browser waits for a first touch to let anything speak,
 * it takes the ink of a main action, a moment late so a voice that does start never makes it blink.
 */
function EarButton({ onPress, voice }: { onPress: () => void; voice: HeardVoice }) {
  const t = useExtracted();
  const audioKey = useAudioKey(onPress);

  return (
    <Button
      {...audioKey}
      aria-label={t("Listen again")}
      className={cn(
        "size-20 rounded-full transition-colors",
        voice.isPlaying && "bg-success/10 text-success-text hover:bg-success/10",
        voice.isWaiting &&
          "bg-primary text-primary-foreground hover:bg-primary/90 starting:bg-secondary starting:text-secondary-foreground delay-1000",
      )}
      data-playing={voice.isPlaying || undefined}
      data-slot="hear-again"
      data-waiting={voice.isWaiting || undefined}
      onClick={onPress}
      size="icon"
      type="button"
      variant="secondary"
    >
      <Volume2Icon aria-hidden="true" style={SPEAKER_SIZE} />
    </Button>
  );
}

function getOptionResult({
  isFixing,
  isPicked,
  option,
}: {
  isFixing: boolean;
  isPicked: boolean;
  option: HeardOption;
}): AnswerOptionResult | null {
  if (option.isCorrect && !isFixing) {
    return "right";
  }

  return isPicked && !option.isCorrect ? "wrong" : null;
}

/** On the card's edge, so it never lies over what a child has to count. */
const VERDICT_PLACE = { top: "-1.25rem" };

function VerdictBadge({ result }: { result: AnswerOptionResult | null }) {
  if (result !== "right" && result !== "wrong") {
    return null;
  }

  const Icon = result === "right" ? CheckIcon : XIcon;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "text-background border-background absolute left-1/2 grid size-8 -translate-x-1/2 place-items-center rounded-full border-2",
        result === "right" ? "bg-success" : "bg-destructive",
      )}
      style={VERDICT_PLACE}
    >
      <Icon className="size-5" strokeWidth={3} />
    </span>
  );
}

function HeardOptions({
  hasNumbers,
  isLocked,
  onPick,
  optionPictures,
  options,
  pickedId,
  showsNames,
  verdict,
}: {
  hasNumbers: boolean;
  isLocked: boolean;
  onPick: (option: HeardOption) => void;
  optionPictures: Readonly<Record<string, PlayableStepImage>>;
  options: readonly HeardOption[];
  pickedId: string | null;
  showsNames: boolean;
  verdict: "checked" | "fixing" | null;
}) {
  const t = useExtracted();
  const { arrives, onPick: feelPick } = useAnswerFeel();

  const pick = (option: HeardOption) => {
    feelPick();
    onPick(option);
  };

  useNumberKeys({
    count: options.length,
    enabled: !isLocked,
    onPick: (index) => {
      const option = options[index];

      if (option) {
        pick(option);
      }
    },
  });

  return (
    <AnswerOptionGroup
      aria-label={t("Answer options")}
      arrives={arrives}
      className={cn("grid w-full gap-3", COLUMNS[options.length])}
    >
      {options.map((option, index) => {
        const isPicked = option.id === pickedId;
        const image = optionPictures[option.id];

        const result = verdict
          ? getOptionResult({ isFixing: verdict === "fixing", isPicked, option })
          : null;

        return (
          <AnswerOption
            aria-keyshortcuts={isLocked ? undefined : shortcutKeys("pick", index)}
            bare
            className={cn("relative p-1", isPicked && "ring-selected ring-2")}
            disabled={isLocked}
            key={option.id}
            layout="stacked"
            marker={index + 1}
            onClick={() => pick(option)}
            picked={isPicked}
            result={result}
            // Under any tone an answer takes, so its picture alone shows what it is.
            style={CLEAR}
          >
            {image && (
              <HeardPicture
                className={cn("mx-auto rounded-sm bg-transparent", ANSWER)}
                image={{ ...image, alt: "" }}
                kind="option"
                loading="eager"
                word={showsNames ? undefined : option.text}
              />
            )}
            <span
              className={cn(
                showsNames ? "px-1 pt-1 text-center text-base leading-snug" : image && "sr-only",
              )}
            >
              {option.text}
            </span>
            {hasNumbers && (
              <span
                aria-hidden="true"
                className="text-center text-4xl leading-tight font-semibold tabular-nums"
              >
                {index + 1}
              </span>
            )}
            <VerdictBadge result={result} />
          </AnswerOption>
        );
      })}
    </AnswerOptionGroup>
  );
}

/**
 * What a child who doesn't read yet sees: one picture, a button to hear it again, and the answers to touch. The
 * words the voice says are always there for a screen reader, and shown when nobody can listen.
 */
export function HeardScreen({
  hasNumbers = false,
  image,
  isLocked,
  onPick,
  onReplay,
  pickedId,
  showsWords,
  step,
  verdict,
  voice,
}: {
  /** On a class's board, where children hold up that many fingers. */
  hasNumbers?: boolean;
  image: PlayableStepImage | null;
  isLocked: boolean;
  onPick: (option: HeardOption) => void;
  /** Null where somebody else has the button, as a board has it on the teacher's phone. */
  onReplay: (() => void) | null;
  pickedId: string | null;
  showsWords: boolean;
  step: HeardStep;
  /** `fixing`: a first miss, whose right answer stays a secret. */
  verdict: "checked" | "fixing" | null;
  voice: HeardVoice;
}) {
  const options = step.kind === "check" ? step.content.options : [];
  const asked = step.kind === "check" ? step.content.question : step.content.text;
  const picked = verdict ? options.find(({ id }) => id === pickedId) : null;
  // Read instead of heard, what a verdict means takes the question's place, as it does in the voice.
  const says = (showsWords && picked?.reason) || asked;
  const { words } = step.content.heard;
  const isOnBoard = useIsOnBoard();
  const count = isOnBoard ? undefined : step.voice?.count;
  // Hearing it again starts the count over.
  const [turn, setTurn] = useState(0);

  return (
    <PlayerContentFrame
      className={cn(
        "flex flex-1 flex-col items-center justify-center gap-5 py-4 sm:gap-6",
        SIDEWAYS,
      )}
      data-slot="heard-screen"
    >
      {image && (
        <div
          className={cn(
            "relative",
            PICTURE_BOX_CLASS,
            options.length > 0 ? ASKED_ABOUT : ALONE,
            PICTURE_SIDEWAYS,
          )}
          style={pictureBoxStyle(DRAWN_PICTURE_SIZE.scene)}
        >
          <HeardPicture className="max-h-full w-full" image={image} loading="eager" priority />
          {count && (
            <CountedThings count={count} key={turn} onSay={voice.say} showsHand={turn === 0} />
          )}
        </div>
      )}
      <div className="flex w-full min-w-0 flex-col items-center gap-5 sm:gap-6 [@media(max-height:30rem)]:flex-1 [@media(max-height:30rem)]:gap-3">
        {words && (
          <p
            className="text-center text-3xl leading-tight font-semibold tracking-wide text-balance"
            data-slot="heard-words"
          >
            {words}
          </p>
        )}
        <h2 className={cn(showsWords ? "text-reading text-center text-balance" : "sr-only")}>
          {says}
        </h2>
        {onReplay && (
          <EarButton
            onPress={() => {
              setTurn(turn + 1);
              onReplay();
            }}
            voice={voice}
          />
        )}
        {options.length > 0 && (
          <HeardOptions
            hasNumbers={hasNumbers}
            isLocked={isLocked}
            onPick={onPick}
            optionPictures={("optionPictures" in step && step.optionPictures) || {}}
            options={options}
            pickedId={pickedId}
            showsNames={showsWords}
            verdict={verdict}
          />
        )}
      </div>
    </PlayerContentFrame>
  );
}
