"use client";

import {
  type CaseScreenStep,
  getCaseScreenProgress,
  pickCaseMove,
} from "../../../_utils/case-progress";
import { useLessonPlayer } from "../../../lesson-player-context";
import { type LessonStepViewProps } from "../../lesson-step-view-props";
import { CaseConversation } from "./case-conversation";
import { CaseDebriefView } from "./case-debrief";
import { CaseIntro } from "./case-intro";
import { useCaseNames } from "./use-case-names";

export function CaseScreenView({
  answer,
  isLocked,
  onAnswer,
  result,
  step,
}: LessonStepViewProps<CaseScreenStep>) {
  const { state } = useLessonPlayer();
  const value = step.content.case;
  const names = useCaseNames(value.team);
  const progress = getCaseScreenProgress({ answer, shown: state.revealed[step.id] ?? 0, step });

  if (progress.stage === "intro") {
    return <CaseIntro names={names} value={value} />;
  }

  if (result && progress.stage === "ended") {
    return (
      <CaseDebriefView
        names={names}
        outcome={progress.outcome}
        steps={progress.steps}
        value={value}
      />
    );
  }

  return (
    <CaseConversation
      isLocked={isLocked}
      names={names}
      onPick={(moveId) =>
        progress.stage === "deciding" &&
        onAnswer(pickCaseMove({ beat: progress.beat.id, confirmed: progress.confirmed, moveId }))
      }
      progress={progress}
      value={value}
    />
  );
}
