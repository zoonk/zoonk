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
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { MinusIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { useStudentNames } from "../class/student-names";
import { getKindPicture } from "../look/kind-stickers";
import { findPathsAction } from "./path-actions";
import { listStopIds } from "./path-changes";
import { PathSheet } from "./path-sheet";
import { StopRow } from "./stop-row";

const PICTURE = 32;
const FACE = 36;
const MOST_GOALS = 6;

type Student = PathRow["students"][number];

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
  const Icon = does === "add" ? PlusIcon : MinusIcon;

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
              description: "Takes an activity out of a learning path. {title} is its name.",
              message: "Take out {title}",
              values: { title },
            })
      }
      busy={busy}
      onClick={onClick}
      size="icon-lg"
      type="button"
      variant="outline"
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
  onSplit: (student: Student) => void;
  students: readonly Student[];
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Students")}</PageSectionTitle>
      <ul className="flex flex-col">
        {students.map((student) => (
          <li
            className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 py-2"
            key={student.personId}
          >
            <span className="flex min-w-0 flex-1 basis-32 items-center gap-3">
              <PersonFace
                isNamed
                person={{ id: student.personId, name: student.name.full }}
                size={FACE}
              />
              <span className="min-w-0 font-medium wrap-anywhere">{student.name.short}</span>
            </span>
            <Button onClick={() => onSplit(student)} size="lg" type="button" variant="outline">
              {t({
                description:
                  "[button] Gives one student of a few a learning path apart from the others, to change by itself.",
                message: "Own path",
              })}
              <span className="sr-only">{student.name.short}</span>
            </Button>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}

/** One row of the paths about to be given. Nothing here is saved or given until all of them are. */
export function EditPath({
  onChange,
  onClose,
  onPick,
  onSplit,
  paths,
  row,
}: {
  onChange: (change: { isLeftOut: true } | { stopIds: readonly string[] }) => void;
  onClose: () => void;
  /** Their paths to another skill, in this one's place. */
  onPick: (skillId: string, found: readonly PathRow[]) => void;
  /** Opens the one student's path apart from the others'. */
  onSplit: (student: Student) => void;
  paths: PathsFor;
  row: PathRow;
}) {
  const t = useExtracted();
  const nameStudents = useStudentNames();
  const [hasFailed, setHasFailed] = useState(false);
  const [isFinding, startFinding] = useTransition();
  const isClosed = useRef(false);
  const { classSubjectId, goal, goals, more, stops, students } = row;

  const takeOut = (stop: FoundStop) =>
    onChange({ stopIds: listStopIds(stops.filter((one) => one !== stop)) });

  const add = (stop: FoundStop) => onChange({ stopIds: listStopIds([...stops, stop]) });

  useEffect(() => {
    isClosed.current = false;

    return () => {
      isClosed.current = true;
    };
  }, []);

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

      // They closed it meanwhile, and may have changed something else since.
      if (isClosed.current) {
        return;
      }

      if (data && data.length > 0) {
        onPick(skillId, data);
        onClose();
      } else {
        setHasFailed(true);
      }
    });

  return (
    <PathSheet onClose={onClose} title={goal.name} who={nameStudents(students)}>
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
        <div aria-busy={isFinding} className="aria-busy:pointer-events-none aria-busy:opacity-60">
          <Goals goals={goals} onPick={pickGoal} />
          {hasFailed && <ChangeSaveError />}
        </div>
      )}
      {students.length > 1 && <Students onSplit={onSplit} students={students} />}
      <Button
        className="self-start"
        edge="start"
        onClick={() => {
          onChange({ isLeftOut: true });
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
    </PathSheet>
  );
}
