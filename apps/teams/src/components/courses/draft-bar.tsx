"use client";

import { useChange } from "@/components/use-change";
import {
  approveTrainingAction,
  changeInWordsAction,
  writeAgainAction,
} from "@/lib/actions/training-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { getChangesPath, getLessonEditPath, getPointsPath } from "@/lib/training-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type SeenTraining } from "./course-draft";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

const MAX_WORDS = 400;

/** Changes a course in somebody's own words: what they type is one more thing it has to say. */
export function ChangeIt({
  company,
  cost,
  isInBar = false,
  lessonId,
  trainingId,
}: {
  company: string;
  cost: WritingCost;
  /** Beside a page's other actions at its top, not in its bottom bar. */
  isInBar?: boolean;
  /** The one to write again. Without it, the closest to what they say. */
  lessonId?: string;
  trainingId: string;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change } = useChange();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setIsOpen(true)} size={isInBar ? "default" : "lg"} variant="outline">
        {t({ description: "Changes a course by saying what to change.", message: "Change it" })}
      </Button>
      {isOpen && (
        <EditTextDialog
          description={t({
            description:
              "Under “Change it”: the closest lesson is written again. {price} is a price, such as About $0.60.",
            message: "The lesson about it is written again. {price}.",
            values: { price: toPrice(1) },
          })}
          label={t("What should it say?")}
          maxLength={MAX_WORDS}
          multiline
          onClose={() => setIsOpen(false)}
          onSave={async (words) => {
            const asked = await changeInWordsAction(company, { lessonId, trainingId, words });

            if (asked.status !== "ready") {
              change(async () => asked, { refusals });
            }

            return asked.status === "ready";
          }}
          placeholder={t("Say what to do if they don’t remember the day")}
          title={t({
            description: "Changes a course by saying what to change.",
            message: "Change it",
          })}
          value=""
        />
      )}
    </>
  );
}

/** The one thing between a course and somebody's yes, first to last, and then giving it. */
function NextStep({
  company,
  training: { editions, id: trainingId, left, notYet, state },
}: {
  company: string;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  const [first] = editions;
  const lessons = first?.lessons ?? [];
  const failed = lessons.filter(({ writing }) => writing === "failed").length;
  const isNamingLost = first?.naming === "failed";

  if (failed > 0 || isNamingLost) {
    return (
      <EnterButton
        busy={pending}
        onClick={() => change(() => writeAgainAction(company, { trainingId }), { refusals })}
      >
        {t({ description: "Writes again what couldn't be written.", message: "Try again" })}
      </EnterButton>
    );
  }

  if ((first?.waiting ?? 0) > 0) {
    return (
      <EnterLink href={getChangesPath({ company, trainingId })}>{t("See what changed")}</EnterLink>
    );
  }

  if (left.openPoints > 0) {
    return (
      <EnterLink href={getPointsPath({ company, trainingId })}>
        {t({
          description: "Opens what a company's documents say that its course doesn't.",
          message: "See what’s missing",
        })}
      </EnterLink>
    );
  }

  if (state === "ready") {
    return (
      <EnterLink href={getCompanyPath(company, `/courses/${trainingId}`)}>
        {t({
          description: "Opens where somebody gives a course to people and sees how it goes.",
          message: "Give it",
        })}
      </EnterLink>
    );
  }

  const unread = lessons.find(({ isRead, writing }) => writing === "written" && !isRead);

  if (notYet === "unread" && unread) {
    return (
      <EnterLink href={getLessonEditPath({ company, lessonId: unread.id, trainingId })}>
        {lessons.some(({ isRead }) => isRead)
          ? t({
              description: "Opens the next lesson nobody read yet.",
              message: "Read the next one",
            })
          : t({ description: "Opens the first lesson of a new course.", message: "Read it" })}
      </EnterLink>
    );
  }

  return (
    <EnterButton
      busy={pending}
      disabled={notYet !== null}
      onClick={() => change(() => approveTrainingAction(company, { trainingId }), { refusals })}
    >
      {t({
        description: "Says yes to a course somebody read whole, so it can be given to people.",
        message: "It’s ready",
      })}
    </EnterButton>
  );
}

export function DraftBar({
  cost,
  ...next
}: React.ComponentProps<typeof NextStep> & { cost: WritingCost }) {
  const { company, training } = next;
  const [first] = training.editions;

  const canChange =
    training.isOwn && (first?.lessons ?? []).some(({ writing }) => writing === "written");

  return (
    <BottomBar>
      <BottomBarActions
        secondary={canChange && <ChangeIt company={company} cost={cost} trainingId={training.id} />}
      >
        <NextStep {...next} />
      </BottomBarActions>
    </BottomBar>
  );
}
