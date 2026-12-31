"use client";

import { RadioChoice } from "@/components/app/radio-choice";
import { SchoolLink } from "@/components/app/school-link";
import { type RoomRun, type RoomSet, splitTeams, startRun } from "@/lib/room/room-run";
import {
  getAskPath,
  getClassPath,
  getClassPlanPath,
  getNewPlanPath,
  getShowLessonPath,
} from "@/lib/school-paths";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type RoomToAsk } from "@zoonk/core/schools/room/get-room";
import { CHECK_LENGTH, MOST_TEAMS } from "@zoonk/core/schools/room/room-answers";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { TaskActionLabel, TaskActions } from "@zoonk/learn/_components/task-layout";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { buttonVariants } from "@zoonk/ui/components/button";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon, HandIcon, ListChecksIcon, MonitorIcon, SquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { HoldCard } from "./hold-card";
import { PickTeams } from "./pick-teams";
import { PrintAnswerCards } from "./print-answer-cards";

function StartHeader({ isKept, room }: { isKept: boolean; room: RoomToAsk }) {
  const t = useExtracted();
  const language = useAppLocale();
  const { classId, classSubjectId, languages, set, skills, subjects } = room;

  // A test is asked as it was given, in the subject it was given in.
  if (isKept || set?.testId) {
    return null;
  }

  return (
    <>
      {subjects.length > 1 && (
        <PageTabs label={t("Subjects")}>
          {subjects.map(({ id, name }) => (
            <PageTab
              current={id === classSubjectId}
              href={getAskPath({ classId, subjectId: id })}
              key={id}
            >
              {readName({ language, languages, name })}
            </PageTab>
          ))}
        </PageTabs>
      )}
      {skills.length > 1 && (
        <nav aria-label={t("Skills")} className="flex flex-wrap gap-2">
          {skills.map(({ id, name }) => (
            <SchoolLink
              aria-current={id === set?.skillId ? "page" : undefined}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "text-muted-foreground aria-[current]:bg-selected-tint aria-[current]:text-foreground picked:forced-fill h-auto min-h-9 py-1.5 whitespace-normal aria-[current]:border-transparent",
              )}
              href={getAskPath({ classId, skillId: id, subjectId: classSubjectId })}
              key={id}
            >
              {name}
            </SchoolLink>
          ))}
        </nav>
      )}
    </>
  );
}

/** Any lesson the class is at can go on its board, one screen at a time. */
function LessonsToShow({ room: { classId, classSubjectId, lessons } }: { room: RoomToAsk }) {
  const t = useExtracted();

  return (
    lessons.length > 0 && (
      <section className="flex flex-col gap-2">
        <h2 className="text-base font-medium">{t("Show a lesson")}</h2>
        <ul className="divide-border/60 flex flex-col divide-y">
          {lessons.map(({ id, title }) => (
            <li key={id}>
              <SchoolLink
                className="flex min-h-12 items-center gap-3 py-2 text-base"
                href={getShowLessonPath({
                  classId,
                  from: "asking",
                  lessonId: id,
                  subjectId: classSubjectId,
                })}
              >
                <MonitorIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
                <span className="min-w-0 flex-1">{title}</span>
                <RowChevron />
              </SchoolLink>
            </li>
          ))}
        </ul>
      </section>
    )
  );
}

/** What the class is at, each a tap from having a lesson and its questions written. */
function TopicsToWrite({
  room: { classSubjectId, topics },
}: {
  room: Pick<RoomToAsk, "classSubjectId" | "topics">;
}) {
  const t = useExtracted();

  return (
    topics.length > 0 && (
      <section className="flex flex-col gap-2">
        <h2 className="text-base font-medium">{t("Create a lesson with questions")}</h2>
        <ul className="divide-border/60 flex flex-col divide-y">
          {topics.map(({ id, title }) => (
            <li key={id}>
              <SchoolLink
                className="flex min-h-12 items-center gap-3 py-2 text-base"
                href={getNewPlanPath({ itemId: id, subjectId: classSubjectId })}
              >
                <span className="min-w-0 flex-1">{title}</span>
                <RowChevron />
              </SchoolLink>
            </li>
          ))}
        </ul>
      </section>
    )
  );
}

/** A class whose lessons ask with pictures has no questions of this kind, and its lessons go on the wall whole. */
function NothingToAsk({ isKept, room }: { isKept: boolean; room: RoomToAsk }) {
  const t = useExtracted();
  const isEmpty = room.lessons.length === 0 && room.topics.length === 0;

  return (
    <TaskFrame
      exitHref={getClassPath(room.classId)}
      footer={
        isEmpty &&
        !isKept && (
          <TaskActions>
            <SchoolLink
              className={buttonVariants({ size: "lg" })}
              href={getClassPlanPath(room.classId)}
            >
              {t("Lesson plans")}
            </SchoolLink>
          </TaskActions>
        )
      }
      headerTitle={room.className}
    >
      <StartHeader isKept={isKept} room={room} />
      {isEmpty && (
        <div className="m-auto flex max-w-72 flex-col items-center gap-5 text-center">
          <p className="text-muted-foreground text-base text-balance">
            {t("Plan this class’s first lesson, and its questions show up here.")}
          </p>
        </div>
      )}
      <LessonsToShow room={room} />
      {!isKept && <TopicsToWrite room={room} />}
    </TaskFrame>
  );
}

/** What a teacher is about to ask, how the class answers, and whether it's a race. One press starts it. */
export function RoomStart({
  boardButton,
  isKept,
  onStart,
  room,
}: {
  boardButton: React.ReactNode;
  isKept: boolean;
  onStart: (run: RoomRun) => void;
  room: RoomToAsk;
}) {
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

function StartWithSet({
  boardButton,
  isKept,
  onStart,
  room,
  set,
}: React.ComponentProps<typeof RoomStart> & { set: RoomSet }) {
  const t = useExtracted();
  const { classId, className, offersCards, place, students } = room;
  const here = students.filter(({ isAway }) => !isAway);
  const [way, setWay] = useState<RoomRun["way"]>(offersCards ? "cards" : "hands");
  const [isRace, setIsRace] = useState(false);
  const isTest = set.testId !== undefined;

  const [teams, setTeams] = useState(() => {
    const isHere = new Set(here.map(({ enrollmentId }) => enrollmentId));
    const last = room.teams.map((team) => team.filter((id) => isHere.has(id)));
    const placed = new Set(last.flat());
    const missing = [...isHere].filter((id) => !placed.has(id));

    return last.length > 1
      ? last.map((team, index) => (index === 0 ? [...team, ...missing] : team))
      : splitTeams({ count: MOST_TEAMS, enrollmentIds: [...isHere] });
  });

  return (
    <TaskFrame
      exitHref={getClassPath(classId)}
      footer={
        <TaskActions>
          <EnterButton
            onClick={() => onStart(startRun({ isRace, now: Date.now(), set, teams, way }))}
          >
            <TaskActionLabel>
              {t({ description: "[start-button] Starts asking a class.", message: "Start" })}
            </TaskActionLabel>
          </EnterButton>
        </TaskActions>
      }
      headerEnd={!isKept && boardButton}
      headerTitle={className}
    >
      <StartHeader isKept={isKept} room={room} />
      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-pretty">{set.title}</h1>
        {!isRace && (
          <ol className="divide-border/60 flex flex-col divide-y">
            {set.questions
              .slice(0, isTest ? undefined : CHECK_LENGTH)
              .map(({ id, language, question }, index) => (
                <li className="flex gap-3 py-2.5 text-base leading-snug" key={id}>
                  <span className="text-muted-foreground w-4 tabular-nums">{index + 1}</span>
                  <span className="min-w-0 flex-1" lang={language}>
                    <ItemLine locale={language} text={question} />
                  </span>
                </li>
              ))}
          </ol>
        )}
      </section>
      {!isTest && (
        <div aria-label={t("How to play")} className="flex gap-2" role="radiogroup">
          <RadioChoice
            icon={<ListChecksIcon aria-hidden="true" data-icon="inline-start" />}
            isOn={!isRace}
            onPick={() => setIsRace(false)}
          >
            {t({
              description: "[question-label] Asks a class a few questions.",
              message: "Questions",
            })}
          </RadioChoice>
          <RadioChoice
            icon={<FlagIcon aria-hidden="true" data-icon="inline-start" />}
            isOn={isRace}
            onPick={() => setIsRace(true)}
          >
            {t({ description: "Tables of a class racing by what they know.", message: "Race" })}
          </RadioChoice>
        </div>
      )}
      {isRace && <PickTeams onChange={setTeams} students={here} teams={teams} />}
      {offersCards && !isTest && (
        <div className="flex gap-2" role="radiogroup" aria-label={t("How the class answers")}>
          <RadioChoice
            icon={<SquareIcon aria-hidden="true" data-icon="inline-start" />}
            isOn={way === "cards"}
            onPick={() => setWay("cards")}
          >
            {t({ description: "Paper cards a class holds up to answer.", message: "Cards" })}
          </RadioChoice>
          <RadioChoice
            icon={<HandIcon aria-hidden="true" data-icon="inline-start" />}
            isOn={way === "hands"}
            onPick={() => setWay("hands")}
          >
            {t({ description: "Students raise their hands to answer.", message: "Hands" })}
          </RadioChoice>
        </div>
      )}
      {way === "cards" && (
        <section className="flex flex-col gap-4">
          <HoldCard />
          {!isKept && <PrintAnswerCards className={className} place={place} students={students} />}
        </section>
      )}
      {!isKept && <LessonsToShow room={room} />}
    </TaskFrame>
  );
}
