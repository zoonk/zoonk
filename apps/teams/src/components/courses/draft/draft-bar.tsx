"use client";

import { useCompany } from "@/components/app/company-context";
import { useGive } from "@/components/give/give";
import { useChange } from "@/components/use-change";
import { approveTrainingAction } from "@/lib/actions/training-actions";
import { leadsPeople } from "@/lib/places";
import { getLessonTryPath, getSituationPath } from "@/lib/training-paths";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { AskForChange } from "../ask-for-change";
import { canChange } from "../can-change";
import { type SeenTraining } from "../seen-training";
import { useCourseRefusals } from "../use-refusals";
import { type WritingCost } from "../writing-price";

type InCompany = { company: string; training: SeenTraining };

/** Nobody says yes to what they didn't read, so until then the way on is the first of it. */
function useToRead({ company, training: { editions, id: trainingId, situation } }: InCompany) {
  const t = useExtracted();

  const unread = editions[0]?.lessons.find(
    ({ isRead, writing }) => writing === "written" && !isRead,
  );

  if (situation && !(situation.isRead && situation.isTested)) {
    return {
      href: getSituationPath({ company, situationId: situation.id, trainingId }),
      label: situation.isTested
        ? t({
            description:
              "A row before a course can be given: opens the conversation it starts with, to read it.",
            message: "Read its practice",
          })
        : t({
            description:
              "A row before a course can be given: opens the conversation it starts with, to have it tested.",
            message: "Test its practice",
          }),
    };
  }

  return unread
    ? {
        href: getLessonTryPath({ company, lessonId: unread.id, trainingId }),
        label: t({
          description: "A button. Opens the first lesson of a new course nobody read yet.",
          message: "Read “{title}”",
          values: { title: unread.title },
        }),
      }
    : null;
}

/** Whoever leads people goes on to who gets it. For anybody else, saying yes is all. */
function ItsReady({
  company,
  training: { editions, id: trainingId, lawGiving: law, picture, title, today },
}: InCompany) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  const mine = useCompany()?.current;
  const minutes = editions[0]?.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0);

  const approve = (onReady?: () => void) =>
    change(() => approveTrainingAction(company, { trainingId }), { onReady, refusals });

  const { press } = useGive({
    company,
    from: {
      take: (onReady) =>
        approve(() =>
          onReady({ law, minutes, picture, thing: { kind: "training", trainingId }, title }),
        ),
    },
    today,
  });

  return (
    <EnterButton busy={pending} onClick={() => (mine && leadsPeople(mine) ? press() : approve())}>
      {t({
        description: "Says yes to a course somebody read whole, so it can be given to people.",
        message: "It’s ready",
      })}
    </EnterButton>
  );
}

/** “It's ready” isn't there while something is left to settle, and neither is a gray button in its place. */
export function DraftBar({
  cost,
  isSettled,
  ...shown
}: InCompany & { cost: WritingCost; isSettled: boolean }) {
  const { company, training } = shown;
  const toRead = useToRead(shown);
  const [first] = training.editions;
  const isWhole = isSettled && (first?.lessons.length ?? 0) > 0 && training.stage === "written";

  const ask = training.stage === "written" && canChange(training) && (
    <AskForChange company={company} cost={cost} trainingId={training.id} />
  );

  if (!isWhole) {
    return ask ? (
      <BottomBar>
        <BottomBarActions>{ask}</BottomBarActions>
      </BottomBar>
    ) : null;
  }

  return (
    <BottomBar>
      <BottomBarActions secondary={ask}>
        {toRead ? (
          <EnterLink href={toRead.href}>{toRead.label}</EnterLink>
        ) : (
          <ItsReady {...shown} />
        )}
      </BottomBarActions>
    </BottomBar>
  );
}
