"use client";

import { useCompany } from "@/components/app/company-context";
import { Give } from "@/components/give/give";
import { useChange } from "@/components/use-change";
import {
  approveTrainingAction,
  changeInWordsAction,
  setCourseMarkAction,
  writeAgainAction,
} from "@/lib/actions/training-actions";
import { leadsPeople } from "@/lib/places";
import {
  getChangesPath,
  getDraftPath,
  getLessonEditPath,
  getPointsPath,
  getSituationPath,
} from "@/lib/training-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { canChange } from "./can-change";
import { type SeenTraining } from "./course-draft";
import { useCourseRefusals } from "./use-refusals";
import { type WritingCost, useWritingPrice } from "./writing-price";

const MAX_WORDS = 400;

/** Eight right answers in ten, until somebody sets another mark in the test's sheet. */
const USUAL_MARK = 80;

/** Changes a course in somebody's own words: what they type is one more thing it has to say. */
export function ChangeIt({
  about,
  company,
  cost,
  isInBar = false,
  lessonId,
  trainingId,
}: {
  /** What's hard for the people who take it: its sentence is already typed, and the course opens once it's asked. */
  about?: string;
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
  const { push } = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const barSize = isInBar ? "bar" : "lg";

  return (
    <>
      <Button onClick={() => setIsOpen(true)} size={about ? "sm" : barSize} variant="outline">
        {about
          ? t({
              description:
                "[button] Beside a subject most people who took a course get wrong: has its lesson written again.",
              message: "Explain it better",
            })
          : t({ description: "Changes a course by saying what to change.", message: "Change it" })}
      </Button>
      {isOpen && (
        <EditTextDialog
          description={t({
            description:
              "Under “Change it”: the closest lesson is written again. {price} is a price, such as About $0.60.",
            message: "The lesson about it is written again. {price}.",
            values: { price: toPrice(1) },
          })}
          draft={
            about &&
            t({
              description:
                "Already typed in the box that asks for a change to a course. {subject} is what most people get wrong.",
              message: "Explain this better, with one more example: {subject}",
              values: { subject: about },
            })
          }
          label={t("What should it say?")}
          maxLength={MAX_WORDS}
          multiline
          onClose={() => setIsOpen(false)}
          onSave={async (words) => {
            const asked = await changeInWordsAction(company, { lessonId, trainingId, words });

            if (asked.status !== "ready") {
              change(async () => asked, { refusals });
            } else if (about) {
              push(getDraftPath({ company, trainingId }));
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

/** The practice opens the course, so it's the first thing to read. */
function hasPracticeToSee({ notYet, situation }: SeenTraining): boolean {
  return (
    situation !== null && ((notYet === "unread" && !situation.isRead) || notYet === "notTested")
  );
}

function PracticeStep({
  company,
  training: { id: trainingId, situation },
}: {
  company: string;
  training: SeenTraining;
}) {
  const t = useExtracted();

  return (
    situation && (
      <EnterLink href={getSituationPath({ company, situationId: situation.id, trainingId })}>
        {t({
          description: "Opens the conversation a new course starts with, to read it.",
          message: "See its practice",
        })}
      </EnterLink>
    )
  );
}

/** New questions wait outside a course people take until somebody read them. */
function TestStep({
  company,
  test: { id: lessonId, isRead },
  trainingId,
}: {
  company: string;
  test: NonNullable<SeenTraining["test"]>;
  trainingId: string;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();

  return isRead ? (
    <EnterButton
      busy={pending}
      onClick={() =>
        change(() => setCourseMarkAction(company, { mark: USUAL_MARK, trainingId }), { refusals })
      }
    >
      {t({
        description: "[button] From now on, a course ends with the test somebody just read.",
        message: "Use this test",
      })}
    </EnterButton>
  ) : (
    <EnterLink href={getLessonEditPath({ company, lessonId, trainingId })}>
      {t({
        description: "[button] Opens a course's new test, to read it.",
        message: "Read the test",
      })}
    </EnterLink>
  );
}

/** The one thing between a course and somebody's yes, first to last, and then giving it. */
function NextStep({ company, training }: { company: string; training: SeenTraining }) {
  const { editions, id: trainingId, left, notYet, state, test, title, today } = training;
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

  if (state === "ready" && test && !test.isPlaced && test.writing === "written") {
    return <TestStep company={company} test={test} trainingId={trainingId} />;
  }

  if (state === "ready") {
    return (
      <Give
        company={company}
        from={{ what: { thing: { kind: "training", trainingId }, title } }}
        size="lg"
        today={today}
        variant="default"
      >
        {t({ description: "[button] Gives a course to people.", message: "Give it" })}
      </Give>
    );
  }

  if (hasPracticeToSee(training)) {
    return <PracticeStep company={company} training={training} />;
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
  const { id: trainingId, left, state } = training;
  const mine = useCompany()?.current;
  const mayGive = mine !== undefined && leadsPeople(mine);
  const [first] = training.editions;

  const waits =
    left.openPoints > 0 ||
    (first?.waiting ?? 0) > 0 ||
    first?.naming === "failed" ||
    first?.lessons.some(({ writing }) => writing === "failed") === true;

  const isDone = state === "ready" && !waits;

  const change = canChange(training) && (
    <ChangeIt company={company} cost={cost} trainingId={trainingId} />
  );

  // Whoever writes courses and leads nobody has nothing left to do with a ready one but change it.
  if (isDone && !mayGive) {
    return change ? (
      <BottomBar>
        <BottomBarActions>{change}</BottomBarActions>
      </BottomBar>
    ) : null;
  }

  return (
    <BottomBar>
      <BottomBarActions secondary={change}>
        <NextStep {...next} />
      </BottomBarActions>
    </BottomBar>
  );
}
