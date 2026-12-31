"use client";

import { type MockEssayView } from "@zoonk/core/exams/mocks/mock-view-contract";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useTakingLong } from "@zoonk/ui/hooks/use-taking-long";
import { useExtracted } from "next-intl";
import { Eyebrow } from "../_components/eyebrow";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../_components/step-card";
import { type StepsItem } from "../_components/steps";
import { TaskMainButton } from "../shell/task-frame";
import { AllFeedbackItem, WritingFeedbackMenu } from "../writing/writing-feedback-menu";
import { type WalkScreen, getWalkScreens, toWalkItems } from "../writing/writing-walk";
import { useMockScreen } from "./mock-context";
import { UnsureFact, useWrittenPlace } from "./mock-labels";
import { MockWrittenScreen } from "./mock-written-result";

const SLOW_GRADING_MS = 30_000;

function PendingState() {
  const t = useExtracted();
  const { runner } = useMockScreen();
  const status = runner.essayGrading;
  const isSlow = useTakingLong({ active: status === "grading", afterMs: SLOW_GRADING_MS });

  if (status === "grading") {
    return (
      <p className="text-muted-foreground flex items-center gap-2 text-sm" role="status">
        <Spinner aria-hidden="true" />
        {isSlow
          ? t("Still grading. This is taking longer than usual.")
          : t("Grading it with the exam’s rubric. It can take up to 30 seconds.")}
      </p>
    );
  }

  return (
    <StepDetail role={status === "idle" ? undefined : "alert"}>
      {status === "idle"
        ? t("It hasn’t been graded yet.")
        : t("That didn’t go through. Try again in a moment.")}
    </StepDetail>
  );
}

function UngradedEssayStep({ essay, eyebrow }: { essay: MockEssayView; eyebrow: string | null }) {
  const t = useExtracted();

  return (
    <StepCard>
      <StepHeader>
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <StepTitle>{essay.writing.title}</StepTitle>
        {essay.status === "blank" && <StepDetail>{t("You left it blank.")}</StepDetail>}
        {essay.unsure && <UnsureFact className="text-sm" />}
      </StepHeader>
      {essay.status === "pending" && <PendingState />}
    </StepCard>
  );
}

/**
 * One step per written answer, which never moves when a late grade fills it. A graded answer's step
 * is the first screen of its walk, under the question's name; "See feedback" opens the rest of the
 * walk inside it, and the mock's own way on stays beside that.
 */
export function useEssayItems(): StepsItem[] {
  const t = useExtracted();
  const writtenPlace = useWrittenPlace();
  const { runner } = useMockScreen();
  const { essays } = runner.view;

  return essays.map((essay): StepsItem => {
    const eyebrow = writtenPlace(essay).label;
    const id = `essay-${essay.itemId}`;
    const { grade } = essay;

    if (!grade) {
      const waits = essay.status === "pending" && runner.essayGrading !== "grading";

      return {
        action: waits && (
          <TaskMainButton onClick={() => void runner.gradeEssays()}>{t("Grade it")}</TaskMainButton>
        ),
        content: <UngradedEssayStep essay={essay} eyebrow={eyebrow} />,
        id,
        skippable: waits,
      };
    }

    const [first = "everything", ...rest] = getWalkScreens(grade);

    const renderMenu = (allFeedback: string | null) => (
      <WritingFeedbackMenu itemId={essay.itemId} screen="mock-result">
        {allFeedback && <AllFeedbackItem to={allFeedback} />}
      </WritingFeedbackMenu>
    );

    const renderScreen = (screen: WalkScreen, title: string | null) => (
      <MockWrittenScreen essay={essay} grade={grade} screen={screen} title={title} />
    );

    return {
      content: renderScreen(first, [eyebrow, essay.writing.title].filter(Boolean).join(" · ")),
      id,
      ...(rest.length > 0 && {
        inner: {
          label: t({
            description:
              "Opens the feedback on one written answer of a mock exam, one part at a time.",
            message: "See feedback",
          }),
          steps: toWalkItems({
            renderMenu,
            renderScreen: (screen) => renderScreen(screen, null),
            screens: rest,
          }),
        },
      }),
      menu: renderMenu(rest.at(-1) ?? null),
    };
  });
}
