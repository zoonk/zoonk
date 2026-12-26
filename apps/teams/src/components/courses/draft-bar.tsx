"use client";

import { useCompany } from "@/components/app/company-context";
import { useChange } from "@/components/use-change";
import { setCourseMarkAction, writeAgainAction } from "@/lib/actions/training-actions";
import { leadsPeople } from "@/lib/places";
import { getChangesPath, getLessonEditPath } from "@/lib/training-paths";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { AskForChange } from "./ask-for-change";
import { canChange } from "./can-change";
import { countToWrite } from "./count-to-write";
import { type SeenTraining } from "./course-draft";
import { FinishDraft } from "./finish-draft";
import { waitsForCheck } from "./not-checked";
import { CheckCourse, TryAgain } from "./try-again";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

/** Eight right answers in ten, until somebody sets another mark in the test's sheet. */
const USUAL_MARK = 80;

type InCompany = { company: string; training: SeenTraining };

/** New questions wait outside a course people take until somebody read them. */
function TestStep({ company, training: { id: trainingId, test } }: InCompany) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();

  if (!test) {
    return null;
  }

  return test.isRead ? (
    <EnterButton
      busy={pending}
      onClick={() =>
        change(() => setCourseMarkAction(company, { mark: USUAL_MARK, trainingId }), { refusals })
      }
    >
      {t({
        description: "A button. From now on, a course ends with the test somebody just read.",
        message: "Use this test",
      })}
    </EnterButton>
  ) : (
    <EnterLink href={getLessonEditPath({ company, lessonId: test.id, trainingId })}>
      {t({
        description: "A button. Opens a course's new test, to read it.",
        message: "Read the test",
      })}
    </EnterLink>
  );
}

function findStep(training: SeenTraining) {
  const { editions, state, test } = training;
  const [first] = editions;

  if (
    first?.naming === "failed" ||
    first?.lessons.some(({ writing }) => writing === "failed") === true
  ) {
    return "failed";
  }

  if (waitsForCheck(training) && first?.waitingToWrite === 0) {
    return "check";
  }

  if ((first?.waiting ?? 0) > 0) {
    return "changes";
  }

  return state === "ready" && test && !test.isPlaced && test.writing === "written"
    ? "test"
    : "finish";
}

export function DraftBar({
  cost,
  openPointIds,
  ...shown
}: InCompany & { cost: WritingCost; openPointIds: readonly string[] }) {
  const t = useExtracted();
  const { company, training } = shown;
  const { id: trainingId, state } = training;
  const mine = useCompany()?.current;
  const mayGive = mine !== undefined && leadsPeople(mine);
  const step = findStep(training);
  const toPrice = useWritingPrice(cost);
  const [first] = training.editions;

  const change = canChange(training) && (
    <AskForChange company={company} cost={cost} trainingId={trainingId} />
  );

  // Whoever writes courses and leads nobody has nothing left to do with a ready one but change it.
  if (step === "finish" && state === "ready" && !mayGive) {
    return change ? (
      <BottomBar>
        <BottomBarActions>{change}</BottomBarActions>
      </BottomBar>
    ) : null;
  }

  return (
    <BottomBar note={step === "failed" && first && toPrice(countToWrite(first))}>
      <BottomBarActions secondary={change}>
        {step === "failed" && <TryAgain ask={() => writeAgainAction(company, { trainingId })} />}
        {step === "check" && <CheckCourse company={company} trainingId={trainingId} />}
        {step === "changes" && (
          <EnterLink href={getChangesPath({ company, trainingId })}>
            {t("See what changed")}
          </EnterLink>
        )}
        {step === "test" && <TestStep {...shown} />}
        {step === "finish" && (
          <FinishDraft {...shown} mayGive={mayGive} openPointIds={openPointIds} />
        )}
      </BottomBarActions>
    </BottomBar>
  );
}
