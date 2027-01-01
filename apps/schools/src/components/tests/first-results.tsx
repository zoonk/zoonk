"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getTeachAgainPath } from "@/lib/tests/teach-again";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { SkillCodes } from "../library/skill-codes";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { findNeeds } from "./find-needs";

type Skill = TestPage["skills"][number];

const ORDER = ["full", "half", "empty"] as const;

/** One dot is one student, full, half or empty. Never whose. */
function StudentDots({ students }: Pick<Skill, "students">) {
  const t = useExtracted();

  const count = (level: (typeof ORDER)[number]) =>
    students.filter((student) => student.level === level).length;

  return (
    <span className="flex flex-wrap gap-1.5 sm:justify-end" data-slot="student-dots">
      <span className="sr-only">
        {t("{full, number} know it, {half, number} know part of it, {empty, number} don’t yet", {
          empty: count("empty"),
          full: count("full"),
          half: count("half"),
        })}
      </span>
      {ORDER.flatMap((level) =>
        Array.from({ length: count(level) }, (_, index) => (
          <span
            aria-hidden="true"
            className="bg-surface-3 flex size-3.5 items-end overflow-hidden rounded-full forced-color-adjust-none"
            key={`${level}-${index}`}
          >
            <span
              className={cn(
                "bg-success w-full",
                level === "full" && "h-full",
                level === "half" && "h-1/2",
                level === "empty" && "h-0",
              )}
            />
          </span>
        )),
      )}
    </span>
  );
}

/** What a class brings to the year: the one thing to start with, and how many know each of the others. */
export function FirstResults({ test }: { test: TestPage }) {
  const t = useExtracted();
  const { classId, classSubjectId, skills } = test;
  const needs = findNeeds(skills);
  const others = skills.filter(({ skillId }) => skillId !== needs?.skillId);

  return (
    <>
      {needs && (
        <CoverShelf>
          <SchoolCover
            actions={
              <EnterLink
                href={getTeachAgainPath({ classId, classSubjectId, ...needs })}
                link={SchoolLink}
                size="lg"
              >
                {t("Start with this")}
              </EnterLink>
            }
            ground="needed"
            line={
              <>
                <SkillCodes className="me-2" codes={needs.codes} />
                {t({
                  description:
                    "Under the skill a class brought least of from earlier years: how many still need it.",
                  message: "{need, number} of {of, number} still need it",
                  values: { need: needs.personIds.length, of: needs.of },
                })}
              </>
            }
            picture={getKindPicture("practice")}
            title={needs.name}
          />
        </CoverShelf>
      )}
      <ul className="divide-border/60 flex flex-col divide-y">
        {others.map(({ codes, name, skillId, students }) => (
          <li
            className="flex flex-col gap-2.5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8"
            key={skillId}
          >
            <span className="min-w-0 leading-snug font-medium">
              <SkillCodes className="me-2" codes={codes} />
              {name}
            </span>
            <StudentDots students={students} />
          </li>
        ))}
      </ul>
    </>
  );
}
