"use client";

import { type ListedPeople } from "@/components/people/listed-people";
import { useJobWords } from "@/components/people/use-job-words";
import { useExtracted } from "next-intl";
import { AdultTiles } from "./adult-tiles";

/** Everybody who works at a school, each with what they do. Somebody who can't get in yet says so in its place. */
export function StaffTiles({ people }: { people: ListedPeople["people"] }) {
  const t = useExtracted();
  const nameJobs = useJobWords();

  return (
    <AdultTiles
      label={t("Staff")}
      people={people.map(({ hasLogin, id, jobs, name }) => ({
        id,
        line: hasLogin ? nameJobs(jobs).join(", ") : t("Hasn’t joined yet"),
        name,
      }))}
    />
  );
}
