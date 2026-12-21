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
import { useExtracted } from "next-intl";
import { TutorAskButton } from "../questions/tutor-dock";
import { LESSON_EXPLAIN_PRIMARY_ID, pressKeepingFocus } from "./_utils/lesson-focus";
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
  const { screen } = useLessonPlayer();
  const { deferred } = useLessonPlayerConfig();

  return (
    <QuestionActions
      ask={<TutorAskButton offer={!deferred && screen.struggleOffer ? "simpler" : undefined} />}
      back={
        <QuestionBack
          disabled={!backEnabled}
          data-lesson-back={sheet ? undefined : true}
          onClick={(event) => pressKeepingFocus(event, onBack)}
        />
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
  content: ActivityContentFor<"sketch"> | ActivityContentFor<"speak">;
  note?: React.ReactNode;
  readings?: ActivityReadings | null;
  onContinue: () => void;
}) {
  const t = useExtracted();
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
        {content.template === "speak" && (
          <div className="flex flex-col gap-1">
            <p className="text-muted-foreground text-sm font-medium">
              {t("Example from the lesson")}
            </p>
            <p className="text-reading">{content.fields.sample}</p>
          </div>
        )}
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
