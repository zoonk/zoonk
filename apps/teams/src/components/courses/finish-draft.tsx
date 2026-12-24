"use client";

import { Give } from "@/components/give/give";
import { useChange } from "@/components/use-change";
import { approveTrainingAction, settlePointsAction } from "@/lib/actions/training-actions";
import { getLessonEditPath, getPointsPath, getSituationPath } from "@/lib/training-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { BookOpenIcon, CircleAlertIcon, type LucideIcon, MessagesSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type SeenTraining } from "./course-draft";
import { OpenPointsWords } from "./open-points-words";
import { useCourseRefusals } from "./use-refusals";

type InCompany = { company: string; training: SeenTraining };

/** What stands between it and somebody's yes, in the order it's settled: reading comes after what rewrites lessons. */
function findLeft({ editions, left, questions, situation, state }: SeenTraining) {
  const isDraft = state === "draft";
  const lessons = editions[0]?.lessons ?? [];

  return {
    isWriting: lessons.length === 0 || left.unwritten > 0 || left.isUnchecked,
    points: left.openPoints,
    practice: isDraft && situation && !(situation.isRead && situation.isTested) ? situation : null,
    questions: questions.filter(({ answer }) => answer === null),
    unread: isDraft
      ? lessons.filter(({ isRead, writing }) => writing === "written" && !isRead)
      : [],
  };
}

/** One thing left, which opens where it's done. A question is answered on the page under the sheet. */
function LeftRow({
  children,
  href,
  icon: Icon,
  isMissing = false,
  onClose,
}: {
  children: React.ReactNode;
  href?: string;
  icon: LucideIcon;
  isMissing?: boolean;
  onClose?: () => void;
}) {
  const row = (
    <>
      <ListRowIcon>
        <Icon className={isMissing ? "text-warning" : undefined} />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
      </ListRowContent>
    </>
  );

  return href ? (
    <ListRowLink href={href}>{row}</ListRowLink>
  ) : (
    <ListRowButton onClick={onClose}>{row}</ListRowButton>
  );
}

function LeftRows({ company, onClose, training }: InCompany & { onClose: () => void }) {
  const t = useExtracted();
  const { documents, id: trainingId } = training;
  const { points, practice, questions, unread } = findLeft(training);
  const [first] = unread;

  return (
    <ListGroup>
      {points > 0 && (
        <LeftRow href={getPointsPath({ company, trainingId })} icon={CircleAlertIcon} isMissing>
          <OpenPointsWords count={points} files={documents.length} />
        </LeftRow>
      )}
      {questions.map(({ id, question }) => (
        <LeftRow icon={CircleAlertIcon} isMissing key={id} onClose={onClose}>
          {question}
        </LeftRow>
      ))}
      {practice && (
        <LeftRow
          href={getSituationPath({ company, situationId: practice.id, trainingId })}
          icon={MessagesSquareIcon}
        >
          {practice.isTested
            ? t({
                description:
                  "A row before a course can be given: opens the conversation it starts with, to read it.",
                message: "Read its practice",
              })
            : t({
                description:
                  "A row before a course can be given: opens the conversation it starts with, to have it tested.",
                message: "Test its practice",
              })}
        </LeftRow>
      )}
      {first && (
        <LeftRow
          href={getLessonEditPath({ company, lessonId: first.id, trainingId })}
          icon={BookOpenIcon}
        >
          {t({
            description:
              "A row before a course can be given: opens the first of its lessons nobody read.",
            message: "Read {count, plural, one {# lesson} other {# lessons}}",
            values: { count: unread.length },
          })}
        </LeftRow>
      )}
    </ListGroup>
  );
}

/** Asked once, at the press that would give it: each thing left, a press away. */
function LeftSheet({
  busy,
  onLeaveOut,
  ...shown
}: React.ComponentProps<typeof LeftRows> & { busy: boolean; onLeaveOut: () => void }) {
  const t = useExtracted();
  const { onClose, training } = shown;
  const { points, practice, questions, unread } = findLeft(training);
  const isOnlyPoints = points > 0 && questions.length === 0 && !practice && unread.length === 0;

  return (
    <Drawer onOpenChange={(open) => !open && !busy && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "Title of a sheet with what's left to do before people get a course.",
              message: "Before people get it",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2 pb-6">
          <LeftRows {...shown} />
        </DrawerContent>
        {isOnlyPoints && (
          <DrawerFooter>
            <EnterButton busy={busy} className="flex-1" onClick={onLeaveOut} size="lg">
              {t({
                description:
                  "[button] Goes on with a course that doesn't say everything its documents do.",
                message: "Leave {count, plural, one {it} other {them}} out",
                values: { count: points },
              })}
            </EnterButton>
          </DrawerFooter>
        )}
      </DrawerPopup>
    </Drawer>
  );
}

/**
 * Gives a course, or says it's ready for whoever leads nobody. Giving a draft is the yes to it, so nobody says it
 * twice. What's still left is asked here and nowhere else.
 */
export function FinishDraft({
  company,
  mayGive,
  openPointIds,
  training,
}: InCompany & { mayGive: boolean; openPointIds: readonly string[] }) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  /** What the press that found something left goes on to. */
  const [held, setHeld] = useState<{ goOn: () => void } | null>(null);
  const { id: trainingId, state, title, today } = training;
  const { isWriting, points, practice, questions, unread } = findLeft(training);
  const isDraft = state === "draft";
  const isLeft = points > 0 || questions.length > 0 || practice !== null || unread.length > 0;
  const what = { thing: { kind: "training" as const, trainingId }, title };

  const finish = (goOn: () => void) => {
    if (isLeft) {
      setHeld({ goOn });
      return;
    }

    change(() => approveTrainingAction(company, { trainingId }), { onReady: goOn, refusals });
  };

  const leaveOut = () =>
    change<unknown>(
      async () => {
        const settled = await settlePointsAction(company, {
          as: "leftOut",
          pointIds: [...openPointIds],
          trainingId,
        });

        return settled.status === "ready" && isDraft
          ? approveTrainingAction(company, { trainingId })
          : settled;
      },
      {
        onReady: () => {
          setHeld(null);
          held?.goOn();
        },
        refusals,
      },
    );

  return (
    <>
      {mayGive ? (
        <Give
          busy={pending}
          company={company}
          disabled={isWriting}
          from={isDraft || isLeft ? { take: (onReady) => finish(() => onReady(what)) } : { what }}
          size="lg"
          today={today}
          variant="default"
        />
      ) : (
        <EnterButton
          busy={pending}
          disabled={isWriting}
          onClick={() =>
            finish(() => {
              /* The page says the rest. */
            })
          }
        >
          {t({
            description: "Says yes to a course somebody read whole, so it can be given to people.",
            message: "It’s ready",
          })}
        </EnterButton>
      )}
      {held && isLeft && (
        <LeftSheet
          busy={pending}
          company={company}
          onClose={() => setHeld(null)}
          onLeaveOut={leaveOut}
          training={training}
        />
      )}
    </>
  );
}
