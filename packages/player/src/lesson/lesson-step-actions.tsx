"use client";
import { type ActivityReadings } from "@zoonk/core/library/activities/activity-readings";
import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import {
  QuestionActions,
  QuestionBack,
  QuestionMainAction,
} from "@zoonk/learn/_components/question-actions";
import { TaskActionBar } from "@zoonk/learn/_components/task-layout";
import { VERDICT_TONE } from "@zoonk/learn/_components/verdict-bar";
import {
  VerdictExplain,
  VerdictExplainPanel,
  useVerdictExplain,
} from "@zoonk/learn/_components/verdict-explain";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { TutorAskButton } from "../questions/tutor-dock";
import { LESSON_EXPLAIN_PRIMARY_ID, pressKeepingFocus } from "./_utils/lesson-focus";
import { endsInProduct, isExplaining } from "./_utils/lesson-steps";
import { ReplayAction } from "./controls/replay-action";
import { useStrugglePause } from "./controls/use-struggle-pause";
import { PracticeVerdict, usePracticeAssessment } from "./feedback/lesson-verdict";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";

export function LessonStepActions({
  children,
  onBack,
  backEnabled,
  secondary,
  sheet = false,
}: {
  children: React.ReactNode;
  onBack: () => void;
  backEnabled: boolean;
  secondary: React.ReactNode;
  sheet?: boolean;
}) {
  const { screen, state } = useLessonPlayer();
  const { deferred, lesson, slots, track } = useLessonPlayerConfig();
  const { isStruggling, quickCheck, step } = screen;
  const isPaused = useStrugglePause(!deferred && !quickCheck && isExplaining(step) ? step : null);

  return (
    <QuestionActions
      ask={
        <TutorAskButton
          offers={!deferred && (isStruggling || isPaused)}
          onOpen={(offered) =>
            track({ name: "Tutor Opened", properties: { lesson_id: lesson.id, offered } })
          }
        />
      }
      back={
        <>
          <QuestionBack
            disabled={!backEnabled}
            data-lesson-back={sheet ? undefined : true}
            onClick={(event) => pressKeepingFocus(event, onBack)}
          />
          {slots.onReplay && endsInProduct(state, step) && (
            <ReplayAction onReplay={slots.onReplay} />
          )}
        </>
      }
      secondary={secondary}
    >
      {children}
    </QuestionActions>
  );
}

export function PracticeActionBar({
  children,
  content,
  note,
  readings,
  onContinue,
}: {
  children: React.ReactNode;
  content: ActivityContentFor<"sketch">;
  note?: React.ReactNode;
  readings?: ActivityReadings | null;
  onContinue: () => void;
}) {
  const assessment = usePracticeAssessment(readings);
  const { lesson, track } = useLessonPlayerConfig();
  const { state } = useLessonPlayer();

  if (!assessment) {
    return (
      <VerdictExplain>
        <TaskActionBar note={note}>{children}</TaskActionBar>
      </VerdictExplain>
    );
  }

  const verdict = assessment.right ? "correct" : "almost";

  return (
    <VerdictExplain
      key="result"
      onOpenChange={(open) => {
        if (open) {
          track({
            name: "Answer Explained",
            properties: { lesson_id: lesson.id, step_kind: "activity", verdict },
          });
        }
      }}
    >
      <TaskActionBar
        arrives={!state.reviewing}
        band={<PracticeVerdict verdict={verdict} points={assessment.points} />}
        tone={VERDICT_TONE[verdict]}
      >
        {children}
      </TaskActionBar>
      <VerdictExplainPanel bar={<PracticeExplainActions onContinue={onContinue} />}>
        <p className="text-title">{content.prompt}</p>
        {assessment.points.map((point) => (
          <p className="text-reading" key={point}>
            {point}
          </p>
        ))}
        {content.check.kind === "explore" && <LessonRichText text={content.check.explanation} />}
      </VerdictExplainPanel>
    </VerdictExplain>
  );
}

function PracticeExplainActions({ onContinue }: { onContinue: () => void }) {
  const { setOpen } = useVerdictExplain();

  return (
    <LessonStepActions sheet backEnabled onBack={() => setOpen(false)} secondary={null}>
      <QuestionMainAction
        action="continue"
        id={LESSON_EXPLAIN_PRIMARY_ID}
        onPress={() => {
          setOpen(false);
          onContinue();
        }}
      />
    </LessonStepActions>
  );
}
