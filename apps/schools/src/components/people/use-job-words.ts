import { type SchoolJob } from "@zoonk/core/schools/roles/jobs";
import { useLocalName } from "../setup/use-local-name";
import { useRoleName } from "./role-name";

/** Names come as their own place writes them. */
const NO_OTHERS: readonly string[] = [];

/**
 * What somebody does here, one line for each thing: a teacher's subject with its classes ("Mathematics · 6A, 6B"),
 * and any other job by its name.
 */
export function useJobWords() {
  const nameRole = useRoleName();
  const toName = useLocalName(NO_OTHERS);

  return (jobs: readonly SchoolJob[]): string[] => {
    const named = jobs.map(({ class: ofClass, name, role, subject }) => ({
      className: ofClass?.name ?? null,
      what: subject ? toName(subject.name) : (name ?? nameRole(role)),
    }));

    return [...Map.groupBy(named, ({ what }) => what)].map(([what, same]) => {
      const classes = same
        .flatMap(({ className }) => className ?? [])
        .toSorted((a, b) => a.localeCompare(b, undefined, { numeric: true }));

      return [what, classes.join(", ")].filter(Boolean).join(" · ");
    });
  };
}
