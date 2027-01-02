import { type SchoolJob } from "@zoonk/core/schools/roles/jobs";
import { useLocalName } from "../setup/use-local-name";
import { useRoleName } from "./role-name";

/** Names come as their own place writes them. */
const NO_OTHERS: readonly string[] = [];

/** What somebody does here, each thing once: a teacher's subject with its classes, and any other job by its name. */
export function useJobs() {
  const nameRole = useRoleName();
  const toName = useLocalName(NO_OTHERS);

  return (jobs: readonly SchoolJob[]) => {
    const named = jobs.map(({ class: ofClass, name, role, subject }) => ({
      className: ofClass?.name ?? null,
      what: subject ? toName(subject.name) : (name ?? nameRole(role)),
    }));

    return [...Map.groupBy(named, ({ what }) => what)].map(([what, same]) => ({
      classes: same
        .flatMap(({ className }) => className ?? [])
        .toSorted((a, b) => a.localeCompare(b, undefined, { numeric: true })),
      what,
    }));
  };
}

/** The same as lines, such as "Mathematics · 6A, 6B". */
export function useJobWords() {
  const readJobs = useJobs();

  return (jobs: readonly SchoolJob[]): string[] =>
    readJobs(jobs).map(({ classes, what }) =>
      [what, classes.join(", ")].filter(Boolean).join(" · "),
    );
}
