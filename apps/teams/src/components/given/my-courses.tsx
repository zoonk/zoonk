"use client";

import { getGivenPath } from "@/lib/learn-paths";
import { type MyCourse, type seeMyCourses } from "@zoonk/core/teams/today/see-my-courses";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { Day } from "./day";
import { GivenIcon } from "./given-icon";

type Props = z.output<typeof seeMyCourses.output> & { company: string; today: Date };

/** Fewer than this are all on screen at once. */
const WORTH_SEARCHING = 9;

function CourseRow({
  company,
  course: { dueOn, givenId, isDone, isRequired, lessons, minutes, title },
  isGiven = false,
  today,
}: {
  company: string;
  course: MyCourse;
  isGiven?: boolean;
  today: Date;
}) {
  const t = useExtracted();
  const count = t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons });

  return (
    <ListRowLink href={getGivenPath(company, givenId)}>
      <ListRowIcon>
        {isDone ? <DoneMark /> : <GivenIcon isRequired={isRequired} kind="training" />}
      </ListRowIcon>
      <ListRowContent className={isGiven ? "py-2.5" : undefined}>
        <ListRowTitle>
          {title}
          {isDone && (
            <span className="sr-only">
              {" "}
              {t({
                description:
                  "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
                id: "studyItemDone",
                message: "Done",
              })}
            </span>
          )}
        </ListRowTitle>
        {isGiven && lessons > 0 && (
          <ListRowDescription>
            {t({
              description: "What a course takes.",
              message: "{count, plural, one {# lesson} other {# lessons}}, {minutes} min",
              values: { count: lessons, minutes: String(minutes) },
            })}
          </ListRowDescription>
        )}
      </ListRowContent>
      <ListRowTrailing>
        {isGiven ? dueOn && dueOn >= today && <Day day={dueOn} today={today} /> : count}
      </ListRowTrailing>
    </ListRowLink>
  );
}

function CourseRows({
  courses,
  title,
  ...row
}: { courses: readonly MyCourse[]; title: string } & Omit<
  React.ComponentProps<typeof CourseRow>,
  "course"
>) {
  return courses.length > 0 ? (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      <ListGroup>
        {courses.map((course) => (
          <CourseRow course={course} key={course.givenId} {...row} />
        ))}
      </ListGroup>
    </PageSection>
  ) : null;
}

/** What the company gave them, then what it leaves open to everybody. */
export function MyCourses({ company, given, open, today }: Props) {
  const t = useExtracted();
  const [typed, setTyped] = useState("");
  const words = typed.trim().toLowerCase();

  const find = (courses: readonly MyCourse[]) =>
    courses.filter(({ title }) => title.toLowerCase().includes(words));

  const found = { given: find(given), open: find(open) };
  const search = t({ description: "The box over a list of courses.", message: "Find a course" });

  return (
    <>
      {given.length + open.length >= WORTH_SEARCHING && (
        <InputGroup className="h-14 rounded-2xl">
          <InputGroupAddon>
            <SearchIcon aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            aria-label={search}
            className="text-base"
            onChange={(event) => setTyped(event.target.value)}
            placeholder={search}
            type="search"
            value={typed}
          />
        </InputGroup>
      )}
      <CourseRows
        company={company}
        courses={found.given}
        isGiven
        title={t({
          description: "Title of the courses the company gave this person.",
          message: "Given to you",
        })}
        today={today}
      />
      <CourseRows
        company={company}
        courses={found.open}
        title={t({
          description: "Title of the courses anybody at the company may take.",
          message: "For anyone here",
        })}
        today={today}
      />
      {words && found.given.length + found.open.length === 0 && (
        <p className="text-muted-foreground text-sm">
          {t({
            description: "A search for a course found nothing.",
            message: "No course like that",
          })}
        </p>
      )}
    </>
  );
}
