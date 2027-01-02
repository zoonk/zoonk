"use client";

import { type ListedPeople } from "@/components/people/listed-people";
import { useJobs } from "@/components/people/use-job-words";
import { useExtracted } from "next-intl";
import { AdultTiles } from "./adult-tiles";

/** Everybody who works at a school: what they do, over their classes. Somebody who can't get in yet says so in its place. */
export function StaffTiles({ people }: { people: ListedPeople["people"] }) {
  const t = useExtracted();
  const readJobs = useJobs();

  return (
    <AdultTiles
      label={t("Staff")}
      people={people.map(({ hasLogin, id, jobs: given, name }) => {
        const jobs = readJobs(given);

        return {
          id,
          lines: hasLogin
            ? [
                jobs.map(({ what }) => what),
                [...new Set(jobs.flatMap(({ classes }) => classes))],
              ].map((words) => words.join(", "))
            : [t("Hasn’t joined yet")],
          name,
        };
      })}
    />
  );
}
