"use client";

import { type PathsFor } from "@/lib/learning-paths";
import {
  type FoundStop,
  type PathGoal,
  type PathRow,
} from "@zoonk/core/schools/paths/path-contract";
import { MOST_STOPS } from "@zoonk/core/schools/paths/path-shape";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { safeAsync } from "@zoonk/utils/error";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { findPathsAction } from "./path-actions";
import { StopRow } from "./stop-row";

const PICTURE = 32;
const FACE = 36;
const MOST_GOALS = 6;

/** Takes an activity out, or puts one in. */
export function StopButton({
  busy,
  does,
  onClick,
  title,
}: {
  busy?: boolean;
  does: "add" | "takeOut";
  onClick: () => void;
  title: string;
}) {
  const t = useExtracted();
  const Icon = does === "add" ? PlusIcon : XIcon;

  return (
    <Button
      aria-label={
        does === "add"
          ? t({
              description: "[button] Puts an activity on a learning path. {title} is its name.",
              message: "Add {title}",
              values: { title },
            })
          : t({
              description:
                "[button] Takes an activity out of a learning path. {title} is its name.",
              message: "Take out {title}",
              values: { title },
            })
      }
      busy={busy}
      onClick={onClick}
      size="icon-lg"
      type="button"
      variant={does === "add" ? "outline" : "ghost"}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}

/** What could be added, under what's there. */
export function MoreStops({ children }: { children: React.ReactNode }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "[heading] Activities a teacher could put on a student's learning path.",
          message: "Add an activity",
        })}
      </PageSectionTitle>
      <ul className="flex flex-col">{children}</ul>
    </PageSection>
  );
}

function Goals({
  goals,
  onPick,
}: {
  goals: readonly PathGoal[];
  onPick: (goal: PathGoal) => void;
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "[heading] Other skills some students could work on in place of this one.",
          message: "Work on something else",
        })}
      </PageSectionTitle>
      <ListGroup>
        {goals.slice(0, MOST_GOALS).map((goal) => (
          <ListRowButton key={goal.id} onClick={() => onPick(goal)}>
            <LessonPicture
              className="size-8 self-center"
              picture={goal.picture ?? getKindPicture("practice")}
              size={PICTURE}
            />
            <ListRowContent>
              <ListRowTitle className="font-normal">{goal.name}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** Who shares these activities, each a press from activities of their own. */
function Students({
  onSplit,
  students,
}: {
  onSplit: (personId: string) => void;
  students: PathRow["students"];
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Students")}</PageSectionTitle>
      <ul className="flex flex-col">
        {students.map(({ name, personId }) => (
          <li className="flex items-center gap-3 py-2" key={personId}>
            <PersonFace isNamed person={{ id: personId, name: name.full }} size={FACE} />
            <span className="min-w-0 flex-1 font-medium wrap-anywhere">{name.short}</span>
            <Button onClick={() => onSplit(personId)} size="lg" type="button" variant="outline">
              {t({
                description:
                  "[button] Gives one student of a few a learning path apart from the others, to change by itself.",
                message: "Own path",
              })}
            </Button>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}

/** One row of the paths about to be given. Nothing here is saved or given until all of them are. */
export function EditPath({
  onClose,
  onDrop,
  onReplace,
  paths,
  row,
}: {
  onClose: () => void;
  /** Gives these students nothing. */
  onDrop: () => void;
  /** Puts these in this one's place. */
  onReplace: (rows: PathRow[]) => void;
  paths: PathsFor;
  row: PathRow;
}) {
  const t = useExtracted();
  const [hasFailed, setHasFailed] = useState(false);
  const [isFinding, startFinding] = useTransition();
  const { classSubjectId, goal, goals, more, stops, students } = row;

  const takeOut = (stop: FoundStop) =>
    onReplace([
      { ...row, more: [...more, stop], stops: stops.filter(({ key }) => key !== stop.key) },
    ]);

  const add = (stop: FoundStop) =>
    onReplace([
      { ...row, more: more.filter(({ key }) => key !== stop.key), stops: [...stops, stop] },
    ]);

  const split = (personId: string) => {
    onReplace([
      { ...row, students: students.filter((student) => student.personId !== personId) },
      { ...row, students: students.filter((student) => student.personId === personId) },
    ]);

    onClose();
  };

  const pickGoal = ({ id: skillId }: PathGoal) =>
    startFinding(async () => {
      setHasFailed(false);

      const { data } = await safeAsync(() =>
        findPathsAction({
          classId: paths.classId,
          classSubjectId,
          personIds: students.map(({ personId }) => personId),
          skillId,
        }),
      );

      if (data && data.length > 0) {
        onReplace(data);
        onClose();
      } else {
        setHasFailed(true);
      }
    });

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>{goal.name}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-8">
          <ol className="flex flex-col">
            {stops.map((stop) => (
              <StopRow
                action={
                  stops.length > 1 && (
                    <StopButton does="takeOut" onClick={() => takeOut(stop)} title={stop.title} />
                  )
                }
                classSubjectId={classSubjectId}
                key={stop.key}
                paths={paths}
                stop={stop}
              />
            ))}
          </ol>
          {more.length > 0 && stops.length < MOST_STOPS && (
            <MoreStops>
              {more.map((stop) => (
                <StopRow
                  action={<StopButton does="add" onClick={() => add(stop)} title={stop.title} />}
                  classSubjectId={classSubjectId}
                  key={stop.key}
                  paths={paths}
                  stop={stop}
                />
              ))}
            </MoreStops>
          )}
          {goals.length > 0 && (
            <div
              aria-busy={isFinding}
              className="aria-busy:pointer-events-none aria-busy:opacity-60"
            >
              <Goals goals={goals} onPick={pickGoal} />
              {hasFailed && <ChangeSaveError />}
            </div>
          )}
          {students.length > 1 && <Students onSplit={split} students={students} />}
          <Button
            className="self-start"
            onClick={() => {
              onDrop();
              onClose();
            }}
            size="lg"
            type="button"
            variant="ghost"
          >
            {t({
              description:
                "[button] Leaves a few students out of the learning paths a teacher is about to give.",
              message: "Don’t give this one",
            })}
          </Button>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
