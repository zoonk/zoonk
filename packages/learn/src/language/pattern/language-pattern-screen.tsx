"use client";

import { type MistakePatternView } from "@zoonk/core/language/patterns/pattern-contract";
import { BottomBarBandSlot } from "@zoonk/ui/components/bottom-bar-band";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { AnswerFeelContext, useQuestionRunFeel } from "../../_components/answer-feel";
import { QuestionActions, QuestionMainAction } from "../../_components/question-actions";
import { AnswersSaveError } from "../../_components/save-error";
import { SheetHeader } from "../../_components/sheet-header";
import { TaskHeaderMenu, TaskHeaderTitle } from "../../_components/task-header";
import { TaskActions } from "../../_components/task-layout";
import { useScreenAtTop } from "../../_utils/use-screen-at-top";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { usePracticeVerb } from "../../conversation/tutor-offer-card";
import { ResultHeaderTitle, ResultStory } from "../../session/story/result-story";
import { getEarnedBeats } from "../../session/story/story-beats";
import {
  TaskStudyBlockSkipItem,
  TaskStudyBlockSkipMenu,
  useStudyBlockSkip,
} from "../../session/study-block-skip-menu";
import { TaskFrame, TaskMainButton, TaskMainLink } from "../../shell/task-frame";
import { PatternDrillQuestion, PatternDrillResult } from "./pattern-drill";
import { PatternIntro, PatternRule, PatternSlip, TyposNote } from "./pattern-intro";
import {
  type PatternDrillAnswers,
  type PatternPracticeResult,
  usePatternDrill,
} from "./use-pattern-drill";

export type { PatternPracticeResult } from "./use-pattern-drill";

/** `practice` resolves to null when the save didn't go through. */
type LanguagePatternActions = {
  dismiss: () => Promise<void>;
  practice: (drill: PatternDrillAnswers) => Promise<PatternPracticeResult | null>;
};

const PERCENT = 100;

/** Opened from a day's block (`continueHref`), the result goes on to the day's next stop. */
function WayOn({ continueHref, exitHref }: { continueHref?: string; exitHref: string }) {
  const t = useExtracted();

  return continueHref ? (
    <TaskMainLink href={continueHref}>{t("Continue")}</TaskMainLink>
  ) : (
    <TaskMainLink href={exitHref} toApp>
      {t({
        description:
          "[button] Finishes an interaction, dismisses a screen, or returns from a result.",
        message: "Done",
      })}
    </TaskMainLink>
  );
}

function TyposPattern({
  dismiss,
  exitHref,
  pattern,
}: {
  dismiss: () => Promise<void>;
  exitHref: string;
  pattern: MistakePatternView;
}) {
  const t = useExtracted();

  useEffect(() => {
    void dismiss();
  }, [dismiss]);

  return (
    <TaskFrame
      exitHref={exitHref}
      exitToApp
      footer={
        <TaskActions>
          <WayOn exitHref={exitHref} />
        </TaskActions>
      }
      headerTitle={<TaskHeaderTitle title={t("Mistake pattern")} />}
    >
      <TyposNote pattern={pattern} />
    </TaskFrame>
  );
}

function RuleMenu({ pattern }: { pattern: MistakePatternView }) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const skip = useStudyBlockSkip();

  return (
    <div className={skip ? undefined : "with-aside:hidden"}>
      <TaskHeaderMenu>
        <DropdownMenuItem
          className="with-aside:hidden"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <BookOpenIcon aria-hidden="true" />
          {t("See the rule")}
        </DropdownMenuItem>
        <TaskStudyBlockSkipItem />
      </TaskHeaderMenu>

      <Drawer onOpenChange={setOpen} open={open}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{pattern.title}</DrawerTitle>
          </SheetHeader>

          <DrawerContent className="flex flex-col gap-6 pt-2">
            <PatternRule pattern={pattern} />
            <PatternSlip pattern={pattern} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </div>
  );
}

export function LanguagePatternScreen({
  actions,
  buddy,
  continueHref,
  exitHref,
  pattern,
}: {
  actions: LanguagePatternActions;
  buddy?: LearnBuddy | null;
  continueHref?: string;
  exitHref: string;
  pattern: MistakePatternView;
}) {
  const t = useExtracted();
  const practice = usePracticeVerb();

  const drill = usePatternDrill({
    drill: pattern.drill,
    patternId: pattern.id,
    practice: actions.practice,
  });

  const { step } = drill;
  const feel = useQuestionRunFeel({ check: drill.checked, isCorrect: drill.isCorrect });
  useScreenAtTop(`${step.kind}:${drill.index}`);

  if (pattern.kind === "typos" || pattern.drill.length === 0) {
    return <TyposPattern dismiss={actions.dismiss} exitHref={exitHref} pattern={pattern} />;
  }

  if (step.kind === "result") {
    const { result } = step;
    const wayOn = <WayOn continueHref={continueHref} exitHref={exitHref} />;

    const earned = getEarnedBeats({
      ceremony: result.ceremony,
      certificates: result.certificates,
      id: pattern.id,
      missions: result.missionMoment ?? null,
      onboardingMissions: result.onboardingMissions,
      reached: result.reached,
    });

    return (
      <ResultStory buddy={buddy} earned={earned} exitHref={exitHref} wayOn={wayOn}>
        {(page) => (
          <TaskFrame
            exitHref={exitHref}
            exitToApp
            footer={<TaskActions>{page.next ?? wayOn}</TaskActions>}
            headerTitle={<ResultHeaderTitle page={page} title={pattern.title} />}
          >
            <PatternDrillResult result={result} />
          </TaskFrame>
        )}
      </ResultStory>
    );
  }

  if (step.kind === "intro" || !drill.question) {
    return (
      <TaskFrame
        exitHref={exitHref}
        exitToApp
        footer={
          <TaskActions>
            <TaskMainButton onClick={drill.start}>{practice}</TaskMainButton>
          </TaskActions>
        }
        headerEnd={<TaskStudyBlockSkipMenu />}
        headerTitle={<TaskHeaderTitle title={t("Mistake pattern")} />}
      >
        <PatternIntro pattern={pattern} />
      </TaskFrame>
    );
  }

  const isLast = drill.index + 1 === pattern.drill.length;
  const checked = drill.answer !== null;

  const position = t("Question {current, number} of {total, number}", {
    current: drill.index + 1,
    total: pattern.drill.length,
  });

  return (
    <BottomBarBandSlot>
      <TaskFrame
        aside={{
          children: (
            <>
              <PatternRule pattern={pattern} />
              <PatternSlip pattern={pattern} />
            </>
          ),
          label: t("The rule"),
          title: t("The rule"),
        }}
        exitHref={exitHref}
        exitToApp
        footer={
          <>
            {drill.failures > 0 && !drill.isSaving && (
              <AnswersSaveError failures={drill.failures} onRetry={drill.retry} />
            )}
            <QuestionActions>
              {checked ? (
                <QuestionMainAction
                  action={isLast ? "seeResult" : "continue"}
                  busy={drill.isSaving}
                  onPress={drill.next}
                />
              ) : (
                <QuestionMainAction
                  action="check"
                  disabled={drill.picked === null}
                  onPress={drill.check}
                />
              )}
            </QuestionActions>
          </>
        }
        headerEnd={<RuleMenu pattern={pattern} />}
        headerTitle={<TaskHeaderTitle title={pattern.title} />}
        progress={{
          label: position,
          segments: drill.segments,
          value: ((drill.index + (checked ? 1 : 0)) / pattern.drill.length) * PERCENT,
        }}
      >
        <AnswerFeelContext value={feel}>
          <PatternDrillQuestion
            answer={drill.answer}
            key={drill.index}
            onPick={drill.pick}
            question={drill.question}
          />
        </AnswerFeelContext>
      </TaskFrame>
    </BottomBarBandSlot>
  );
}
