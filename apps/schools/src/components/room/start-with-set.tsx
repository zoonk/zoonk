"use client";

import { type RoomRun, type RoomSet, splitTeams, startRun } from "@/lib/room/room-run";
import { getClassPath } from "@/lib/school-paths";
import { type RoomToAsk } from "@zoonk/core/schools/room/get-room";
import { CHECK_LENGTH, MOST_TEAMS } from "@zoonk/core/schools/room/room-answers";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  TASK_GUTTER_CLASS,
  TaskActionLabel,
  TaskActions,
} from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { Button } from "@zoonk/ui/components/button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Door, Doors } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";
import { OpenLineButton } from "../look/open-line";
import { SchoolCover } from "../look/school-cover";
import { AskSubjects } from "./ask-subjects";
import { PickTeams } from "./pick-teams";
import { type StartSheet, StartSheets } from "./start-sheets";
import { useAskTitle } from "./use-ask-title";

const RACE = getSticker("flag");
const OTHERS = getSticker("magnifying glass");

export type StartProps = {
  boardButton: React.ReactNode;
  isKept: boolean;
  onStart: (run: RoomRun) => void;
  room: RoomToAsk;
};

/** Last time's tables with whoever is here now, or as even as they come. */
function placeTeams(room: RoomToAsk): string[][] {
  const isHere = new Set(
    room.students.flatMap(({ enrollmentId, isAway }) => (isAway ? [] : [enrollmentId])),
  );

  const last = room.teams.map((team) => team.filter((id) => isHere.has(id)));
  const placed = new Set(last.flat());
  const missing = [...isHere].filter((id) => !placed.has(id));

  return last.length > 1
    ? last.map((team, index) => (index === 0 ? [...team, ...missing] : team))
    : splitTeams({ count: MOST_TEAMS, enrollmentIds: [...isHere] });
}

/** What the cover starts, and the other ways to ask, each a press away. */
export function StartWithSet({
  boardButton,
  isKept,
  onStart,
  room,
  set,
}: StartProps & { set: RoomSet }) {
  const t = useExtracted();
  const title = useAskTitle();
  const { classId, lessons, offersCards, skills, students } = room;
  const here = students.filter(({ isAway }) => !isAway);
  const [way, setWay] = useState<RoomRun["way"]>(offersCards ? "cards" : "hands");
  const [isRace, setIsRace] = useState(false);
  const [open, setOpen] = useState<StartSheet | null>(null);
  const isTest = set.testId !== undefined;
  const questions = set.questions.slice(0, isTest ? undefined : CHECK_LENGTH);

  const [teams, setTeams] = useState(() => placeTeams(room));

  const start = () => onStart(startRun({ isRace, now: Date.now(), set, teams, way }));
  const startWord = t({ description: "[start-button] Starts asking a class.", message: "Start" });
  const race = t({ description: "Tables of a class racing by what they know.", message: "A race" });
  const others = t("Other questions");
  const show = t("Show a lesson");
  const cards = t({ description: "Paper cards a class holds up to answer.", message: "Cards" });

  const howMany = t({
    description: "[practice-count] The questions of a quick check.",
    id: "quickCheckQuestions",
    message: "{count, plural, one {# question} other {# questions}}",
    values: { count: questions.length },
  });

  if (isRace) {
    return (
      <TaskFrame
        exitHref={getClassPath(classId)}
        footer={
          <TaskActions>
            <Button onClick={() => setIsRace(false)} variant="outline">
              <TaskActionLabel>{t("Back")}</TaskActionLabel>
            </Button>
            <EnterButton onClick={start}>
              <TaskActionLabel>{startWord}</TaskActionLabel>
            </EnterButton>
          </TaskActions>
        }
        headerTitle={<h1>{title}</h1>}
      >
        <PickTeams onChange={setTeams} students={here} teams={teams} />
      </TaskFrame>
    );
  }

  return (
    <TaskFrame
      exitHref={getClassPath(classId)}
      headerEnd={!isKept && boardButton}
      headerTitle={<h1>{title}</h1>}
    >
      <AskSubjects isKept={isKept} room={room} />
      <CoverShelf className={TASK_GUTTER_CLASS}>
        <SchoolCover
          actions={
            <EnterButton onClick={start} size="lg">
              {startWord}
            </EnterButton>
          }
          fields={
            offersCards &&
            !isTest && (
              <NativeSelect
                aria-label={t("How the class answers")}
                className="bg-background"
                onChange={({ target }) => setWay(target.value === "cards" ? "cards" : "hands")}
                value={way}
              >
                <NativeSelectOption value="cards">{cards}</NativeSelectOption>
                <NativeSelectOption value="hands">
                  {t({ description: "Students raise their hands to answer.", message: "Hands" })}
                </NativeSelectOption>
              </NativeSelect>
            )
          }
          line={
            <OpenLineButton aria-haspopup="dialog" onClick={() => setOpen("questions")}>
              {howMany}
            </OpenLineButton>
          }
          picture={getKindPicture("askClass")}
          title={set.title}
        />
      </CoverShelf>
      <Doors>
        {!isTest && <Door open={{ onClick: () => setIsRace(true) }} picture={RACE} title={race} />}
        {!isTest && !isKept && skills.length > 1 && (
          <Door open={{ onClick: () => setOpen("others") }} picture={OTHERS} title={others} />
        )}
        {!isKept && lessons.length > 0 && (
          <Door kind="wall" open={{ onClick: () => setOpen("lessons") }} title={show} />
        )}
        {way === "cards" && (
          <Door kind="papers" open={{ onClick: () => setOpen("cards") }} title={cards} />
        )}
      </Doors>
      {open && (
        <StartSheets
          isKept={isKept}
          onClose={() => setOpen(null)}
          open={open}
          questions={questions}
          room={room}
          titles={{ cards, lessons: show, others, questions: howMany }}
        />
      )}
    </TaskFrame>
  );
}
