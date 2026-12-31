"use client";

import { type RoomQuestion } from "@/lib/room/room-run";
import { getAskPath } from "@/lib/school-paths";
import { type RoomToAsk } from "@zoonk/core/schools/room/get-room";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { Door, Doors } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";
import { PlanSheet } from "../plan/plan-sheet";
import { HoldCard } from "./hold-card";
import { LessonDoors } from "./lesson-doors";
import { PrintAnswerCards } from "./print-answer-cards";

export type StartSheet = "cards" | "lessons" | "others" | "questions";

/** What each way to ask opens: what's asked, other questions, a lesson for the wall, or the paper cards. */
export function StartSheets({
  isKept,
  onClose,
  open,
  questions,
  room,
  titles,
}: {
  isKept: boolean;
  onClose: () => void;
  open: StartSheet;
  questions: readonly RoomQuestion[];
  room: RoomToAsk;
  titles: Readonly<Record<StartSheet, string>>;
}) {
  const { classId, className, classSubjectId, place, skills, students } = room;

  if (open === "questions") {
    return (
      <PlanSheet kind="askClass" onClose={onClose} title={titles.questions}>
        <ol className="divide-border/60 flex flex-col divide-y">
          {questions.map(({ id, language, question }, index) => (
            <li className="flex gap-3 py-2.5 text-base leading-snug" key={id}>
              <span className="text-muted-foreground w-4 tabular-nums">{index + 1}</span>
              <span className="min-w-0 flex-1" lang={language}>
                <ItemLine locale={language} text={question} />
              </span>
            </li>
          ))}
        </ol>
      </PlanSheet>
    );
  }

  if (open === "others") {
    return (
      <PlanSheet onClose={onClose} title={titles.others}>
        <Doors>
          {skills.map(({ id, name, picture }) => (
            <Door
              key={id}
              open={{ href: getAskPath({ classId, skillId: id, subjectId: classSubjectId }) }}
              picture={picture ?? getKindPicture("askClass")}
              title={name}
            />
          ))}
        </Doors>
      </PlanSheet>
    );
  }

  if (open === "lessons") {
    return (
      <PlanSheet onClose={onClose} title={titles.lessons}>
        <LessonDoors room={room} />
      </PlanSheet>
    );
  }

  return (
    <PlanSheet
      foot={!isKept && <PrintAnswerCards className={className} place={place} students={students} />}
      onClose={onClose}
      title={titles.cards}
    >
      <HoldCard />
    </PlanSheet>
  );
}
