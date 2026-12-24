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
import { getClassPath } from "@/lib/school-paths";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { RaceTrack } from "./race-track";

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
  const hasCounts = !(run.isRace && run.way === "hands");

  return (
    <TaskFrame
      exitHref={getClassPath(classId)}
      footer={
        <TaskActions>
          {!isKept && (
            <Button onClick={onAgain} size="xl" variant="outline">
              <TaskActionLabel>
                {t({ description: "[button] Asks a class more questions.", message: "Ask more" })}
              </TaskActionLabel>
            </Button>
          )}
          <EnterLink href={getClassPath(classId)} link={SchoolLink}>
            <TaskActionLabel>
              {t({
                description: "[button] Leaves a finished lesson for the Today page.",
                message: "Done",
              })}
            </TaskActionLabel>
          </EnterLink>
        </TaskActions>
      }
      footerNote={isWaiting && <p>{t("Saved on this phone. It sends when there’s internet.")}</p>}
    >
      <h1 className="text-2xl font-semibold tracking-tight text-pretty">{set.title}</h1>
      {run.isRace && (
        <div className="@container w-full">
          <RaceTrack isOver teams={getTeamPlaces({ run, set })} />
        </div>
      )}
      {hasCounts && (
        <ol className="flex flex-col gap-5">
          {asked.map((one) => {
            const question = findQuestion(set, one.questionId);
            const of = countAnswered(one);
            const got = question ? (countBars({ asked: one, question })[question.right] ?? 0) : 0;

            return question ? (
              <li className="flex flex-col gap-2" key={question.id}>
                <span className="text-base leading-snug" lang={question.language}>
                  <ItemLine locale={question.language} text={question.question} />
                </span>
                <span className="flex items-center gap-3">
                  <Meter className="h-2 flex-1">
                    <MeterFill className="bg-success" share={got / Math.max(of, 1)} />
                  </Meter>
                  <span className="text-sm font-medium tabular-nums">
                    {t({
                      description: "How many students got a question right, of how many answered.",
                      message: "{got, number} of {of, number}",
                      values: { got, of },
                    })}
                  </span>
                </span>
              </li>
            ) : null;
          })}
        </ol>
      )}
    </TaskFrame>
  );
}
