"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getClassPath, getClassPlanPath, getNewPlanPath } from "@/lib/school-paths";
import { type RoomToAsk } from "@zoonk/core/schools/room/get-room";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { TASK_GUTTER_CLASS } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { useExtracted } from "next-intl";
import { Door, Doors } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { AskSubjects } from "./ask-subjects";
import { LessonDoors } from "./lesson-doors";
import { type StartProps, StartWithSet } from "./start-with-set";

/** A class whose lessons ask with pictures has no questions of this kind, and its lessons go on the wall whole. */
function NothingToAsk({ isKept, room }: { isKept: boolean; room: RoomToAsk }) {
  const t = useExtracted();
  const { classId, classSubjectId, className, lessons, topics } = room;

  return (
    <TaskFrame exitHref={getClassPath(classId)} headerTitle={className}>
      <AskSubjects isKept={isKept} room={room} />
      {lessons.length === 0 && (
        <CoverShelf className={TASK_GUTTER_CLASS}>
          <SchoolCover
            actions={
              !isKept && (
                <EnterLink
                  href={getClassPlanPath(classId, { subjectId: classSubjectId })}
                  link={SchoolLink}
                  size="lg"
                >
                  {t({
                    description: "[button] Opens what a class is going to be taught.",
                    message: "Open the plan",
                  })}
                </EnterLink>
              )
            }
            line={t("Its questions show up here")}
            picture={getKindPicture("plan")}
            title={t("Plan a lesson first")}
          />
        </CoverShelf>
      )}
      <LessonDoors room={room} />
      {!isKept && topics.length > 0 && (
        <Doors>
          {topics.map(({ id, picture, title }) => (
            <Door
              key={id}
              open={{ href: getNewPlanPath({ itemId: id, subjectId: classSubjectId }) }}
              picture={picture ?? getKindPicture("lesson")}
              title={title}
            />
          ))}
        </Doors>
      )}
    </TaskFrame>
  );
}

/** What a teacher is about to ask, how the class answers, and whether it's a race. One press starts it. */
export function RoomStart({ boardButton, isKept, onStart, room }: StartProps) {
  const { set } = room;

  return set ? (
    <StartWithSet
      boardButton={boardButton}
      isKept={isKept}
      key={set.skillId}
      onStart={onStart}
      room={room}
      set={set}
    />
  ) : (
    <NothingToAsk isKept={isKept} room={room} />
  );
}
