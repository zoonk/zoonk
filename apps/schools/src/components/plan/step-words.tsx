"use client";

import { BoardText } from "@zoonk/print/board-text";
import { useExtracted } from "next-intl";
import { InLanguage } from "../app/in-language";
import { ActivityWords } from "./activity-words";
import { type PlanContent, type PlanStep } from "./plan-parts";

/** What the teacher says, sees and does if it goes wrong: everything of a step but what to do. */
function Said({
  activity,
  change,
  isTeaching,
  step: { board, kind, say, watch },
  students,
}: {
  activity: PlanContent["plan"]["activity"];
  change: string | null;
  isTeaching: boolean;
  step: PlanStep;
  students: number;
}) {
  const t = useExtracted();

  return (
    <>
      {say && (
        <p className="bg-muted/70 rounded-xl p-4 text-lg leading-7 font-medium text-pretty">
          <q>{say}</q>
        </p>
      )}
      {board && !isTeaching && (
        <div className="ring-border/70 flex flex-col gap-1 rounded-xl p-4 text-base ring-1 ring-inset">
          <span className="text-muted-foreground text-xs">
            {t({ description: "The classroom's chalkboard.", message: "On the board" })}
          </span>
          <BoardText text={board} />
        </div>
      )}
      {change && <p className="text-base leading-7">{change}</p>}
      <p className="text-base leading-7">
        <b className="font-medium">
          {t({
            description: "What a teacher sees that says students got it.",
            message: "Look for",
          })}
        </b>{" "}
        {watch}
      </p>
      {kind === "activity" && <ActivityWords activity={activity} students={students} />}
    </>
  );
}

/** A step in full, all of it in the language it's written in. */
export function StepWords({
  isTeaching = false,
  language,
  ...said
}: Omit<React.ComponentProps<typeof Said>, "isTeaching"> & {
  /** In front of the class, what to do and the board are on the screen already. */
  isTeaching?: boolean;
  language: string;
}) {
  return (
    <div className="flex flex-col gap-4" lang={language}>
      <InLanguage language={language}>
        {!isTeaching && <p className="text-lg leading-7 text-pretty">{said.step.do}</p>}
        <Said isTeaching={isTeaching} {...said} />
      </InLanguage>
    </div>
  );
}
