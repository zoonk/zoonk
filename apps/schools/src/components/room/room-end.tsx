"use client";

import { SchoolLink } from "@/components/app/school-link";
import {
  type RoomRun,
  type RoomSet,
  countAnswered,
  countBars,
  findQuestion,
  getTeamPlaces,
} from "@/lib/room/room-run";
import { getClassPath, getTestPath } from "@/lib/school-paths";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { RoomGoal } from "../goal/room-goal";
import { SeeClassTest } from "../tests/see-class-test";
import { RaceTrack } from "./race-track";
import { RoomTally } from "./room-tally";

/** How the class did with each question. Who needs what is on the class's own page. */
export function RoomEnd({
  classId,
  isKept,
  isWaiting,
  onAgain,
  run,
  set,
}: {
  classId: string;
  isKept: boolean;
  /** Still only on this phone. */
  isWaiting: boolean;
  onAgain: () => void;
  run: RoomRun;
  set: RoomSet;
}) {
  const t = useExtracted();
  const asked = run.asked.filter(({ isShown }) => isShown);
  const hasCounts = !set.testId && !(run.isRace && run.way === "hands");

  return (
    <TaskFrame
      exitHref={getClassPath(classId)}
      footer={
        <TaskActions>
          {!isKept && !set.testId && (
            <Button onClick={onAgain} size="xl" variant="outline">
              <TaskActionLabel>
                {t({ description: "[button] Asks a class more questions.", message: "Ask more" })}
              </TaskActionLabel>
            </Button>
          )}
          <EnterLink
            href={set.testId ? getTestPath(set.testId) : getClassPath(classId)}
            link={SchoolLink}
          >
            {set.testId ? (
              <SeeClassTest />
            ) : (
              <TaskActionLabel>
                {t({
                  description: "[button] Leaves a finished lesson for the Today page.",
                  message: "Done",
                })}
              </TaskActionLabel>
            )}
          </EnterLink>
        </TaskActions>
      }
      footerNote={isWaiting && <p>{t("Saved on this device. It sends when there’s internet.")}</p>}
    >
      <h1 className="text-2xl font-semibold tracking-tight text-pretty">{set.title}</h1>
      {run.isRace && (
        <div className="@container w-full">
          <RaceTrack isOver teams={getTeamPlaces({ run, set })} />
        </div>
      )}
      {hasCounts && (
        <RoomTally
          questions={asked.flatMap((one) => {
            const question = findQuestion(set, one.questionId);

            return question
              ? [
                  {
                    id: question.id,
                    language: question.language,
                    of: countAnswered(one),
                    right: countBars({ asked: one, question })[question.right] ?? 0,
                    text: question.question,
                  },
                ]
              : [];
          })}
        />
      )}
      {!set.testId && !isWaiting && <RoomGoal classId={classId} />}
    </TaskFrame>
  );
}
