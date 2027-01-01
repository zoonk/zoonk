"use client";

import { type PersonPart, getPersonPartPath } from "@/lib/person-paths";
import { getGradesPath, getPapersPath } from "@/lib/school-paths";
import { useExtracted } from "next-intl";
import { Door, Doors } from "../look/doors";
import { type PictureKind } from "../look/kind-stickers";
import { usePartNames } from "./use-part-names";

const KINDS = {
  class: "wall",
  days: "plan",
  family: "home",
  health: "health",
  notes: "notes",
  work: "theirWork",
} as const satisfies Partial<Record<PersonPart, PictureKind>>;

export type StudentDoor = keyof typeof KINDS;

/** What there is about one student, each a page of its own and only for whoever may open it. */
export function StudentDoors({
  classId,
  className,
  daysAway,
  doors,
  isHomeSilent,
  marks,
  personId,
  seesPapers,
}: {
  classId: string | undefined;
  className: string | undefined;
  /** This term's, for whoever sees them. */
  daysAway: number;
  /** In the order they're drawn. */
  doors: readonly StudentDoor[];
  /** Nobody at home gets the school's messages, and whoever is reading can't change it. */
  isHomeSilent: boolean;
  /** What the place calls them, such as "Grades". Null for whoever doesn't see them. */
  marks: string | null;
  personId: string;
  /** Every subject's grades at once, which a teacher of one subject doesn't have. */
  seesPapers: boolean;
}) {
  const t = useExtracted();
  const names = usePartNames();

  const lines: Partial<Record<StudentDoor, React.ReactNode>> = {
    class: className,
    days: daysAway > 0 ? daysAway : undefined,
    family: isHomeSilent && (
      <span className="text-warning-text">
        {t({
          description:
            "On a student's card “Family”: no adult of theirs gets the school's messages. The family is who doesn't get them.",
          message: "Gets no messages",
        })}
      </span>
    ),
  };

  return (
    <Doors>
      {doors.map((part) => (
        <Door
          isLocked={part === "health"}
          key={part}
          kind={KINDS[part]}
          open={{ href: getPersonPartPath({ part, personId }) }}
          title={names[part]}
        >
          {lines[part]}
        </Door>
      ))}
      {marks && classId && (
        <Door kind="grades" open={{ href: getGradesPath({ classId }) }} title={marks} />
      )}
      {seesPapers && classId && (
        <Door
          kind="reportCard"
          open={{ href: getPapersPath(classId, personId) }}
          title={t({
            description: "A student's grades of a term, on paper.",
            message: "Report card",
          })}
        />
      )}
    </Doors>
  );
}
