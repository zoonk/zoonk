"use client";

import { AnswerOption, AnswerOptionGroup } from "@zoonk/learn/_components/answer-option";
import {
  QuestionActions,
  QuestionBack,
  QuestionMainAction,
} from "@zoonk/learn/_components/question-actions";
import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { TaskActionBar, TaskAsideSection } from "@zoonk/learn/_components/task-layout";
import {
  VerdictBar,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarVerdict,
} from "@zoonk/learn/_components/verdict-bar";
import {
  VerdictExplain,
  VerdictExplainPanel,
  useVerdictExplain,
} from "@zoonk/learn/_components/verdict-explain";
import { Button } from "@zoonk/ui/components/button";
import { Volume2Icon } from "lucide-react";
import { useState } from "react";
import { AskBuddy, TaskScreen } from "./task-screen";
import { AHEAD, BEFORE, type Shot, VERDICT_SHOTS } from "./verdict-shots";
import { WRITTEN_SHOTS } from "./verdict-written-shots";

function ExplainBody() {
  return (
    <>
      <p className="text-muted-foreground text-sm">Which single photon carries the most energy?</p>
      <p className="text-title">A violet photon</p>
      <ol className="text-reading flex list-decimal flex-col gap-3 ps-5 leading-relaxed">
        <li>A photon&apos;s energy depends only on its wavelength.</li>
        <li>The shorter the wave, the more energy the photon carries.</li>
        <li>Of these four, violet light has the shortest waves.</li>
      </ol>
      <p className="text-muted-foreground text-sm leading-relaxed">
        The screen that builds the lesson fills this panel: worked steps, the lesson&apos;s own
        sentence, hints, and a way to ask.
      </p>
    </>
  );
}

function Actions({ shot, sheet = false }: { sheet?: boolean; shot: Shot }) {
  const { open, setOpen } = useVerdictExplain();
  const { action = "continue", back = true, buddy = true } = shot;

  return (
    <QuestionActions>
      {back && <QuestionBack onClick={open ? () => setOpen(false) : undefined} />}
      {shot.sound && (
        <Button aria-label="Play again" className="size-11 shrink-0" size="icon" variant="outline">
          <Volume2Icon aria-hidden="true" />
        </Button>
      )}
      <QuestionMainAction
        action={action}
        id={sheet ? "explain-main-action" : undefined}
        onPress={shot.onPress}
      >
        {shot.actionLabel}
      </QuestionMainAction>
      {buddy && <AskBuddy />}
    </QuestionActions>
  );
}

function Screen({ arrives = false, shot }: { arrives?: boolean; shot: Shot }) {
  const { docked } = useVerdictExplain();

  return (
    <TaskScreen
      aside={{
        children: (
          <TaskAsideSection title="From the lesson">
            <p className="text-reading leading-relaxed">
              Light comes in packets. The shorter the wave, the more energy each packet carries.
            </p>
          </TaskAsideSection>
        ),
        label: "From the lesson",
      }}
      bar={
        <>
          <TaskActionBar arrives={arrives} band={shot.band} tone={shot.tone}>
            <Actions shot={shot} />
          </TaskActionBar>

          <VerdictExplainPanel bar={<Actions sheet shot={shot} />}>
            <ExplainBody />
          </VerdictExplainPanel>
        </>
      }
      escHeld={docked}
      segments={shot.segments}
    >
      <QuestionTitle heading="h1" muted={Boolean(shot.band)}>
        {shot.question}
      </QuestionTitle>

      {shot.options && (
        <AnswerOptionGroup arrives={arrives}>
          {shot.options.map((option, index) => (
            <AnswerOption
              disabled={Boolean(shot.band)}
              key={option.label}
              marker={index + 1}
              onClick={shot.onPick ? () => shot.onPick?.(index) : undefined}
              picked={option.picked ?? false}
              result={option.result}
            >
              {option.label}
            </AnswerOption>
          ))}
        </AnswerOptionGroup>
      )}

      {shot.body}
    </TaskScreen>
  );
}

const LIVE_RIGHT = 2;

/** A question to answer, so the check's motion plays: the bar's rise, the marks, a miss's dip. */
function LiveScreen() {
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const wrong = VERDICT_SHOTS.wrong;
  const right = picked === LIVE_RIGHT;

  if (!wrong?.options) {
    return null;
  }

  const options = wrong.options.map(({ label }, index) => ({
    label,
    picked: index === picked,
    result: checked ? getLiveResult({ index, picked }) : undefined,
  }));

  const again = () => {
    setChecked(false);
    setPicked(null);
  };

  const shot: Shot = checked
    ? {
        actionLabel: "Try it again",
        band: right ? (
          <VerdictBar tone="right">
            <VerdictBarHeader>
              <VerdictBarVerdict verdict="correct" />
            </VerdictBarHeader>
            <VerdictBarReason>
              A photon&apos;s energy grows as its wavelength shrinks, and violet has the shortest
              waves of these.
            </VerdictBarReason>
          </VerdictBar>
        ) : (
          wrong.band
        ),
        onPress: again,
        options,
        question: wrong.question,
        segments: [...BEFORE, right ? "right" : "wrong", ...AHEAD],
        tone: right ? "right" : "wrong",
      }
    : {
        action: "check",
        onPick: setPicked,
        onPress: picked === null ? undefined : () => setChecked(true),
        options,
        question: wrong.question,
        segments: [...BEFORE, "current", ...AHEAD],
      };

  return <Screen arrives={checked} shot={shot} />;
}

function getLiveResult({ index, picked }: { index: number; picked: number | null }) {
  if (index === LIVE_RIGHT) {
    return "right" as const;
  }

  return index === picked ? ("wrong" as const) : undefined;
}

export function VerdictBarSpecimen({ state }: { state: string }) {
  const shot = VERDICT_SHOTS[state] ?? WRITTEN_SHOTS[state] ?? VERDICT_SHOTS.wrong;

  if (!shot) {
    return null;
  }

  return (
    <VerdictExplain>{state === "live" ? <LiveScreen /> : <Screen shot={shot} />}</VerdictExplain>
  );
}

export function ExplainSpecimen({ state }: { state: string }) {
  const [open, setOpen] = useState(state === "open");
  const shot = VERDICT_SHOTS.wrong;

  if (!shot) {
    return null;
  }

  return (
    <VerdictExplain onOpenChange={setOpen} open={open}>
      <Screen shot={shot} />
    </VerdictExplain>
  );
}
