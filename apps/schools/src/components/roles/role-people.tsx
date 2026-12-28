"use client";

import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useExtracted } from "next-intl";
import { useJobWords } from "../people/use-job-words";
import { type SeenRole } from "./role-table";

/** Who has the role now. A job is given and taken away on each person's own page. */
export function RolePeople({ people }: { people: SeenRole["people"] }) {
  const t = useExtracted();
  const formatDay = useFormatIsoDate();
  const nameJobs = useJobWords();

  if (people.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Who has it")}</PageSectionTitle>
      <ListGroup>
        {people.map(({ hasLogin, jobs, lastDay, name, personId, students }) => {
          const inClasses = jobs.filter((job) => job.class !== null);

          const about = [
            ...nameJobs(inClasses),
            students.join(", "),
            lastDay &&
              t({
                description: "The last day someone has a role at a school.",
                message: "Until {day}",
                values: { day: formatDay(lastDay) },
              }),
            !hasLogin && t("Hasn’t joined yet"),
          ].flatMap((words) => words || []);

          return (
            <ListRowLink href={`/people/${personId}`} key={personId}>
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
                {about.map((words) => (
                  <ListRowDescription key={words}>{words}</ListRowDescription>
                ))}
              </ListRowContent>
            </ListRowLink>
          );
        })}
      </ListGroup>
    </PageSection>
  );
}
