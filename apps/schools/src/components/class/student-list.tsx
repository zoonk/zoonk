"use client";

import { getStudentPath } from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { CircleAlertIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { QuickNote } from "../notes/quick-note";
import { Face } from "./face";
import { SkillCells, type SkillState } from "./skill-cells";

type Student = SeenClass["students"][number];

function NoteFace({ name, onPress }: { name: Student["name"]; onPress: () => void }) {
  const t = useExtracted();

  return (
    <button
      aria-label={[name.initials, t("Write a note about {name}", { name: name.full })].join(" · ")}
      className="focus-visible:ring-ring/50 hit-area press relative rounded-full outline-none focus-visible:ring-[3px]"
      onClick={onPress}
      suppressHydrationWarning
      type="button"
    >
      <Face initials={name.initials} />
      <span
        aria-hidden="true"
        className="bg-background text-muted-foreground ring-border absolute -inset-e-1 -bottom-1 flex size-4 items-center justify-center rounded-full ring-1"
      >
        <PencilIcon className="size-2.5" />
      </span>
    </button>
  );
}

function Alerts({ alerts }: { alerts: readonly string[] }) {
  return alerts.map((alert) => (
    <ListRowDescription className="flex items-start gap-1.5" key={alert}>
      <CircleAlertIcon aria-hidden="true" className="text-warning mt-px size-3.5 shrink-0" />
      {alert}
    </ListRowDescription>
  ));
}

function StudentLink({
  states,
  student: { alerts, name, personId },
}: {
  states: readonly SkillState[];
  student: Student;
}) {
  const t = useExtracted();
  const count = (state: SkillState) => states.filter((one) => one === state).length;

  return (
    <ListRowLink className="min-w-0 flex-1" href={getStudentPath(personId)}>
      <ListRowContent className="min-h-13">
        <ListRowTitle>{name.full}</ListRowTitle>
        <Alerts alerts={alerts} />
      </ListRowContent>
      {states.length > 0 && (
        <SkillCells
          label={t(
            "{all, plural, one {Knows {known, number} of # skill, learning {learning, number}} other {Knows {known, number} of # skills, learning {learning, number}}}",
            { all: states.length, known: count("full"), learning: count("half") },
          )}
          states={states}
        />
      )}
    </ListRowLink>
  );
}

const NO_STATES: readonly SkillState[] = [];

/** Each student with what everyone must know about them and the unit's skills. */
export function StudentList({
  hasFamilies,
  noteKinds,
  states,
  students,
}: {
  hasFamilies: boolean;
  noteKinds: SeenClass["noteKinds"];
  /** By person. */
  states: Partial<Record<string, SkillState[]>>;
  students: readonly Student[];
}) {
  const [person, setPerson] = useState<{ id: string; name: string } | null>(null);

  return (
    <>
      <ListGroup>
        {students.map((student) => {
          const { name, personId } = student;

          return (
            <div className="relative flex items-center gap-3" key={personId}>
              {noteKinds.length > 0 ? (
                <NoteFace
                  name={name}
                  onPress={() => setPerson({ id: personId, name: name.full })}
                />
              ) : (
                <Face initials={name.initials} />
              )}
              <StudentLink states={states[personId] ?? NO_STATES} student={student} />
            </div>
          );
        })}
      </ListGroup>
      <QuickNote
        hasFamilies={hasFamilies}
        kinds={noteKinds}
        onClose={() => setPerson(null)}
        person={person}
      />
    </>
  );
}
