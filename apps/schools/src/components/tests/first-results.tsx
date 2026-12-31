"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getTeachAgainPath } from "@/lib/tests/teach-again";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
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

  return (
    <>
      {needs && (
        <section className="ring-border flex flex-col gap-5 rounded-2xl p-5 ring-1 ring-inset sm:flex-row sm:items-end sm:justify-between sm:p-7">
          <div className="flex min-w-0 flex-col gap-2">
            <BigQuantity>
              {t({
                description: "How many students need something, of how many took the test.",
                message: "{need, number} of {of, number}",
                values: { need: needs.personIds.length, of: needs.of },
              })}
            </BigQuantity>
            <h2 className="text-lg leading-snug font-medium text-balance">
              {t({
                description:
                  "After a number of students. {skill} is the name of a skill, such as Multiplication tables.",
                message: "still need: {skill}",
                values: { skill: needs.name },
              })}
            </h2>
          </div>
          {/* oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the page. */}
          <EnterLink
            className="shrink-0"
            href={getTeachAgainPath({ classId, classSubjectId, ...needs })}
            link={SchoolLink}
            size="lg"
          >
            {t("Start with this")}
          </EnterLink>
        </section>
      )}
      <PageSection>
        <PageSectionTitle>{t("What they know")}</PageSectionTitle>
        <ul className="divide-border/60 flex flex-col divide-y">
          {skills.map(({ name, skillId, students }) => (
            <li
              className="flex flex-col gap-2.5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8"
              key={skillId}
            >
              <span className="min-w-0 leading-snug font-medium">{name}</span>
              <StudentDots students={students} />
            </li>
          ))}
        </ul>
      </PageSection>
    </>
  );
}
