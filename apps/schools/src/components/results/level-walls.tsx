"use client";

import { StudentWall } from "@/components/look/student-wall";
import { getStudentPath } from "@/lib/school-paths";
import { type getReportSkill } from "@zoonk/core/schools/results/get-results";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useLevelNames } from "../student/use-level-names";

type Skill = NonNullable<
  Extract<Awaited<ReturnType<typeof getReportSkill>>, { status: "ready" }>["data"]
>;

/** Whom to help comes first. Nobody has a number beside them. */
const LEVELS = ["needsHand", "gettingThere", "knows"] as const;

/** Who of a class stands where on one skill, each a press from their own page. */
export function LevelWalls({ students }: Pick<Skill, "students">) {
  const names = useLevelNames();

  return LEVELS.map((level) => ({
    level,
    own: students.filter((student) => student.level === level),
  }))
    .filter(({ own }) => own.length > 0)
    .map(({ level, own }) => (
      <PageSection key={level}>
        <PageSectionTitle>{names[level]}</PageSectionTitle>
        <StudentWall
          label={names[level]}
          students={own.map(({ name, personId }) => ({
            href: getStudentPath(personId),
            name,
            personId,
          }))}
        />
      </PageSection>
    ));
}
