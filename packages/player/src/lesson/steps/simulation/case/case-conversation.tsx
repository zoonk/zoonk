"use client";

import { type CaseStep, getCaseMeters } from "@zoonk/core/library/simulations/chapter-case-run";
import {
  type ChapterCase,
  type ChapterCaseBeat,
  type ChapterCaseMove,
} from "@zoonk/core/library/steps/contract/chapter-case-content";
import { type SituationChoice } from "@zoonk/core/library/steps/contract/simulation-content";
import { Disclosure } from "@zoonk/learn/_components/disclosure";
import { ListRowIcon } from "@zoonk/learn/_components/list-group";
import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { getScrollBehavior } from "@zoonk/ui/lib/scroll-behavior";
import { FileTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Ref, useEffect, useRef } from "react";
import {
  PlayerChoiceSceneOptionText,
  PlayerChoiceSceneOptions,
} from "../../../../components/player-choice-scene";
import { PlayerReadScene } from "../../../../components/player-read-scene";
import { type CaseProgress } from "../../../_utils/case-progress";
import { LESSON_CONTENT_ID } from "../../../_utils/lesson-focus";
import { CaseEffectsView, CaseMeters } from "./case-meters";
import { CaseMessageView, CasePanelView, CasePickView, CaseTimeJump } from "./case-parts";
import { type CaseNames } from "./use-case-names";

type PlayingProgress = Exclude<CaseProgress, { stage: "intro" }>;

function CaseTurn({
  choices,
  move,
  names,
  node,
  value,
  visualRef,
}: {
  choices: readonly SituationChoice[];
  move: ChapterCaseMove | null;
  names: CaseNames;
  node: ChapterCaseBeat;
  value: ChapterCase;
  visualRef?: Ref<HTMLLIElement>;
}) {
  const slots = value.team;

  return (
    <>
      {node.messages.map((message, index) => (
        <CaseMessageView
          key={`${node.id}-message-${String(index)}`}
          message={message}
          names={names}
          slots={slots}
        />
      ))}
      {node.visual && (
        <li className="scroll-mt-4" data-slot="challenge-visual" ref={visualRef}>
          <LessonVisual compact visual={node.visual} />
        </li>
      )}
      {move && (
        <>
          <CasePickView text={names.fill(move.label)} />
          <CaseEffectsView fill={names.fill} meters={getCaseMeters(value, choices)} />
          {move.replies.map((reply, index) => (
            <CaseMessageView
              key={`${node.id}-reply-${String(index)}`}
              message={reply}
              names={names}
              slots={slots}
            />
          ))}
          {move.timeJump && <CaseTimeJump fill={names.fill} jump={move.timeJump} />}
        </>
      )}
    </>
  );
}

function CaseDecision({
  isLocked,
  names,
  onPick,
  panels,
  progress,
}: {
  isLocked: boolean;
  names: CaseNames;
  onPick: (moveId: string | null) => void;
  panels: ChapterCase["panels"];
  progress: Extract<PlayingProgress, { stage: "deciding" }>;
}) {
  const t = useExtracted();
  const { beat: node } = progress;

  return (
    <div className="flex flex-col gap-4" data-slot="challenge-decision">
      <div id={`challenge-prompt-${node.id}`}>
        <QuestionTitle text={names.fill(node.prompt)} />
      </div>

      {panels.length > 0 && (
        <Disclosure
          icon={
            <ListRowIcon>
              <FileTextIcon />
            </ListRowIcon>
          }
          key={node.id}
          title={t({
            description: "Opens the figures shown at the start of a challenge.",
            message: "Starting figures",
          })}
        >
          {panels.map((panel, index) => {
            const key = `panel-${index}`;
            return <CasePanelView fill={names.fill} key={key} panel={panel} />;
          })}
        </Disclosure>
      )}

      <PlayerChoiceSceneOptions
        ariaLabel={t("Your options")}
        isLocked={isLocked}
        onSelect={(id) => onPick(id === progress.pendingMoveId ? null : id)}
        options={node.moves.map((move) => ({
          content: (
            <PlayerChoiceSceneOptionText>
              <LessonRichText text={names.fill(move.label)} />
            </PlayerChoiceSceneOptionText>
          ),
          isCorrect: false,
          key: move.id,
        }))}
        selectedKey={progress.pendingMoveId}
      />
    </div>
  );
}

function pixels(value: string): number {
  return Number(value.replace("px", ""));
}

/**
 * `scrollIntoView({ block: "nearest" })` on the lesson's own scroller only: the browser's version
 * also scrolls every ancestor sideways, which slides the whole player when anything in it is wider
 * than the screen.
 */
function scrollNearest(element: HTMLElement): void {
  const scroller = element.closest(`#${LESSON_CONTENT_ID}`);

  if (!scroller) {
    return;
  }

  const style = getComputedStyle(element);
  const box = element.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  const top = box.top - pixels(style.scrollMarginTop) - view.top;
  const bottom = box.bottom + pixels(style.scrollMarginBottom) - view.top - scroller.clientHeight;

  if ((top >= 0 && bottom <= 0) || (top < 0 && bottom > 0)) {
    return;
  }

  scroller.scrollBy({
    behavior: getScrollBehavior(),
    top: top < 0 ? Math.max(top, bottom) : Math.min(top, bottom),
  });
}

/** A decision's chart comes into view with the decision when both fit, and from its top when not. */
function useNewestInView(count: number) {
  const decisionRef = useRef<HTMLDivElement>(null);
  const visualRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    const decision = decisionRef.current;
    const visual = visualRef.current;

    if (count === 0 || !decision) {
      return;
    }

    if (visual) {
      const below = decision.getBoundingClientRect().bottom - visual.getBoundingClientRect().bottom;
      const margin = getComputedStyle(decision).scrollMarginBottom;
      visual.style.scrollMarginBottom = `calc(${String(below)}px + ${margin})`;
    }

    scrollNearest(visual ?? decision);
  }, [count]);

  return { decisionRef, visualRef };
}

export function CaseConversation({
  isLocked,
  names,
  onPick,
  progress,
  value,
}: {
  isLocked: boolean;
  names: CaseNames;
  onPick: (moveId: string | null) => void;
  progress: PlayingProgress;
  value: ChapterCase;
}) {
  const t = useExtracted();
  const { confirmed, steps } = progress;
  const { decisionRef, visualRef } = useNewestInView(steps.length);

  const turns: { beat: ChapterCaseBeat; move: CaseStep["move"] | null }[] = [
    ...steps,
    ...(progress.stage === "deciding" ? [{ beat: progress.beat, move: null }] : []),
  ];

  return (
    <PlayerReadScene className="items-stretch gap-5 sm:gap-5">
      <CaseMeters
        fill={names.fill}
        hasMoved={steps.length > 0}
        meters={getCaseMeters(value, confirmed)}
      />

      <div aria-label={t("Conversation")} role="log">
        <ol className="flex flex-col gap-4">
          {turns.map((turn, index) => (
            <CaseTurn
              choices={confirmed.slice(0, index + 1)}
              key={turn.beat.id}
              move={turn.move}
              names={names}
              node={turn.beat}
              value={value}
              visualRef={turn.move ? undefined : visualRef}
            />
          ))}
        </ol>
      </div>

      <div className="scroll-mb-32" ref={decisionRef}>
        {progress.stage === "deciding" ? (
          <CaseDecision
            isLocked={isLocked}
            names={names}
            onPick={onPick}
            panels={value.panels}
            progress={progress}
          />
        ) : null}
      </div>
    </PlayerReadScene>
  );
}
