import { getStudentPath } from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { CircleAlertIcon, TargetIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Face } from "./face";

/**
 * A class's students in the school's own order. Under a name is only what a teacher acts on: what everyone must
 * know about them, and the skills they need a hand with.
 */
export function StudentList({
  isNumbered,
  needs,
  students,
}: {
  /** Where the school calls a class by its numbers, so a list that isn't by name says why. */
  isNumbered: boolean;
  /** The names of the skills, by person. Nobody else is here. */
  needs: ReadonlyMap<string, readonly string[]>;
  students: SeenClass["students"];
}) {
  const t = useExtracted();

  return (
    <ListGroup>
      {students.map(({ alerts, name, number, personId }) => (
        <ListRowLink href={getStudentPath(personId)} key={personId}>
          <ListRowLeading>
            <Face initials={name.initials} />
          </ListRowLeading>
          <ListRowContent className="min-h-13">
            <ListRowTitle>
              {isNumbered && number !== null && (
                <span className="text-muted-foreground me-2 inline-block min-w-4 text-end font-mono text-xs font-normal tabular-nums">
                  {number}
                </span>
              )}
              {name.full}
            </ListRowTitle>
            {alerts.map((alert) => (
              <ListRowDescription className="flex items-start gap-1.5" key={alert}>
                <CircleAlertIcon
                  aria-hidden="true"
                  className="text-warning mt-px size-3.5 shrink-0"
                />
                {alert}
              </ListRowDescription>
            ))}
            {needs.has(personId) && (
              <ListRowDescription className="flex items-start gap-1.5">
                <TargetIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                <span className="sr-only">{t("Needs a hand")}</span>
                {needs.get(personId)?.join(" · ")}
              </ListRowDescription>
            )}
          </ListRowContent>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
