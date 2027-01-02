"use client";

import { areLong } from "@zoonk/core/library/drawings/long-part";
import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { getScrollBehavior } from "@zoonk/ui/lib/scroll-behavior";
import { playSound } from "@zoonk/ui/lib/sounds";
import { cn } from "@zoonk/ui/lib/utils";
import { useEffect, useId, useRef, useState } from "react";
import { PracticeWorkContext, usePracticeState } from "../../activities/_utils/use-practice-state";
import { FILL_FOR_ENDINGS_CLASS, InteractiveStepLayout } from "../../components/step-layouts";
import { type SmallBox, SmallDrawing } from "../../drawings/small-drawing";
import { usePlayerInteractionState } from "../../player-context";
import { LessonContext } from "../_components/lesson-step-text";
import { type DrawnBoardStep } from "../_utils/drawn-steps";
import { exerciseDraft } from "../_utils/lesson-place";
import { useBoardBeat, useIsOnBoard } from "../board-beat";
import { BoardResult } from "../feedback/board-result";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { type LessonStepViewProps } from "../steps/lesson-step-view-props";
import { useCheckWhenAnswered } from "../use-check-when-answered";
import { AskedSituation } from "./asked-situation";
import {
  BOARD_WORK_KEY,
  NOTHING_TAPPED,
  boardProgressSchema,
  reopenBoard,
  tapEnding,
} from "./drawn-board-state";
import { type EndingLayout, EndingRow } from "./ending-row";
import { LandedSituations } from "./landed-situations";
import { getSituations } from "./situation";
import { useLessonDrawing } from "./use-lesson-drawing";

type BoardSize = {
  box?: SmallBox;
  /** Past this height the rows would only grow emptier. */
  grid?: string;
  layout: EndingLayout;
  picture?: string;
};

const TWO: BoardSize = {
  box: { height: 128, width: 190 },
  grid: "max-h-80 sm:grid-cols-2",
  layout: "beside",
  picture: "min-h-22 sm:min-h-40",
};

const THREE: BoardSize = {
  box: { height: 104, width: 190 },
  grid: "max-h-116 sm:grid-cols-3",
  layout: "beside",
  picture: "min-h-18 sm:min-h-28 [@media(height<41rem)]:max-sm:min-h-15",
};

const FOUR: BoardSize = {
  box: { height: 74, width: 160 },
  grid: "max-h-128 sm:grid-cols-2",
  layout: "beside",
  picture: "min-h-13 sm:min-h-28 [@media(height<41rem)]:max-sm:min-h-11",
};

const LONG: BoardSize = {
  box: { height: 84, width: 337 },
  grid: "max-h-105",
  layout: "long",
  picture: "min-h-11 sm:min-h-18 [@media(height<41rem)]:max-sm:min-h-9",
};

const WORDS: BoardSize = { layout: "words" };

/** An answer with more to say takes its room from the others. */
const SHARED_CLASS = cn(
  FILL_FOR_ENDINGS_CLASS,
  "*:flex-[1_1_0] sm:grid sm:max-h-none sm:auto-rows-fr",
);

function getSize(endings: DrawnBoardStep["content"]["fields"]["drawn"]["endings"]): BoardSize {
  const parts = endings.flatMap(({ part }) => part ?? []);

  if (parts.length < endings.length) {
    return WORDS;
  }

  if (areLong(parts)) {
    return LONG;
  }

  if (endings.length < 3) {
    return TWO;
  }

  return endings.length === 3 ? THREE : FOUR;
}

/** How long an answer stays marked right before it's an answer to the next question like the others. */
const RIGHT_MS = 1200;

type Landing = { from: DOMRect | null; groupId: string };

function useLanding() {
  const [landing, setLanding] = useState<Landing | null>(null);

  useEffect(() => {
    if (!landing) {
      return;
    }

    const timer = setTimeout(() => setLanding(null), RIGHT_MS);
    return () => clearTimeout(timer);
  }, [landing]);

  return [landing, setLanding] as const;
}

/**
 * The lesson's own endings, drawn small, and one new situation at a time to put on one of them. A
 * wrong tap says why and they tap again, so it ends with every situation in its place.
 */
function DrawnBoard({
  answer,
  isLocked,
  onAnswer,
  result,
  step,
}: LessonStepViewProps<DrawnBoardStep>) {
  const labelId = useId();
  const question = useRef<HTMLDivElement>(null);
  const askedIcon = useRef<HTMLSpanElement>(null);
  const [landing, setLanding] = useLanding();
  const drawing = useLessonDrawing();
  const { arrives } = useAnswerFeel();
  const { soundsEnabled } = useLessonPlayerConfig();
  const interaction = usePlayerInteractionState();
  const checkWhenAnswered = useCheckWhenAnswered(answer !== undefined);

  const { check, fields, prompt } = step.content;
  const { endings } = fields.drawn;
  const situations = getSituations(fields);

  const [made, setMade] = usePracticeState(BOARD_WORK_KEY, boardProgressSchema, NOTHING_TAPPED);

  const isOnBoard = useIsOnBoard();
  // Nobody answers there, so its last one has nothing to be asked again for.
  const kept = isOnBoard ? made : reopenBoard(made, situations.length);
  const progress = answer ? { ...made, landed: situations.length, tried: [] } : kept;

  const { landed, tried } = progress;
  const asked = situations[landed];
  const isOpen = asked !== undefined && !isLocked && !result;
  const missed = tried.at(-1);
  const { box, grid, layout, picture } = getSize(endings);

  const tap = (groupId: string) => {
    if (!isOpen || tried.includes(groupId)) {
      return;
    }

    const next = tapEnding({ groupId, progress, situation: asked });
    const isRight = next.landed > landed;
    setMade(next);

    setLanding(
      isRight ? { from: askedIcon.current?.getBoundingClientRect() ?? null, groupId } : null,
    );

    playSound(isRight ? "right" : "select", { silent: !soundsEnabled });

    if (next.landed === situations.length) {
      checkWhenAnswered();
      onAnswer({ answer: { kind: "assignment", pairs: next.firstTaps }, kind: "activity" });
    } else if (isRight) {
      // With large text the answers can be a scroll below, and the next question comes in up here.
      question.current?.scrollIntoView({ behavior: getScrollBehavior(), block: "nearest" });
    }
  };

  useBoardBeat((beat) => {
    const put = situations
      .slice(landed, beat)
      .reduce(
        (last, situation) => tapEnding({ groupId: situation.groupId, progress: last, situation }),
        progress,
      );

    const last = situations[put.landed - 1];

    if (last && put.landed > landed) {
      setMade(put);

      setLanding({
        from: askedIcon.current?.getBoundingClientRect() ?? null,
        groupId: last.groupId,
      });

      playSound("right", { silent: !soundsEnabled });
    }
  });

  useNumberKeys({
    count: endings.length,
    enabled: isOpen && interaction !== "paused",
    onPick: (index) => tap(endings[index]?.groupId ?? ""),
  });

  // The last one stays with its question once everything is in place.
  const shown = asked ?? situations.at(-1);
  const isSaidByAsk = situations.some((situation) => situation.ask === prompt);

  return (
    <InteractiveStepLayout
      className={cn(
        "gap-5 [@media(height<41rem)]:gap-3 [@media(height<41rem)]:pb-3",
        FILL_FOR_ENDINGS_CLASS,
      )}
    >
      <div
        className="flex scroll-mt-4 flex-col gap-3 [@media(height<41rem)]:gap-1.5"
        id={labelId}
        ref={question}
      >
        {!isSaidByAsk && <LessonContext>{prompt}</LessonContext>}
        <AskedSituation
          arrives={landing !== null && asked !== undefined}
          iconRef={askedIcon}
          shownId={shown?.id}
          situations={situations}
        />
      </div>

      <div
        aria-labelledby={labelId}
        className={cn(
          "flex flex-col gap-2 select-none [@media(height<41rem)]:gap-1.5",
          layout !== "words" && cn(SHARED_CLASS, grid),
        )}
        data-bar-anchor=""
        data-slot="drawn-board"
        role="group"
      >
        {endings.map(({ groupId, part, place }, index) => {
          const own = situations.slice(0, landed).filter((item) => item.groupId === groupId);

          return (
            <EndingRow
              dips={arrives}
              index={index}
              isOpen={isOpen}
              isRight={landing?.groupId === groupId || (!asked && own.length > 0)}
              isTried={tried.includes(groupId)}
              key={groupId}
              label={fields.groups.find(({ id }) => id === groupId)?.label ?? ""}
              landed={
                own.length > 0 && <LandedSituations from={landing?.from ?? null} landed={own} />
              }
              layout={layout}
              onTap={() => tap(groupId)}
              pictureClass={picture}
              why={missed === groupId ? asked?.why : undefined}
            >
              {part && <SmallDrawing box={box} drawing={drawing} fills part={part} place={place} />}
            </EndingRow>
          );
        })}
      </div>

      {isOnBoard && "explanation" in check && (
        <BoardResult isShown={!asked} line={check.explanation} />
      )}

      <p aria-live="polite" className="sr-only">
        {missed && asked?.why}
        {!missed && landed > 0 && asked && (
          <>
            <LessonRichText text={asked.text} /> <LessonRichText text={asked.ask} />
          </>
        )}
      </p>
    </InteractiveStepLayout>
  );
}

/** Keeps what was tapped with the learner's place, so leaving halfway neither clears a miss nor starts it over. */
export function DrawnBoardView(props: LessonStepViewProps<DrawnBoardStep>) {
  const { actions, state } = useLessonPlayer();
  const { id } = props.step;

  return (
    <PracticeWorkContext
      value={{
        edit: (key, value) => actions.editPractice?.(id, key, value),
        work: exerciseDraft(state, id)?.work,
      }}
    >
      <DrawnBoard {...props} />
    </PracticeWorkContext>
  );
}
