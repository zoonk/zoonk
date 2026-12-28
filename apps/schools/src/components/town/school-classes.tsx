"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type SeenTownSchool } from "@zoonk/core/schools/town/see-town-school";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";
import { Need } from "../app/need";
import { CameToday } from "../today/came-today";
import { useNow } from "../today/use-now";
import { useStudentCount } from "./use-student-count";

/** Who's at school today, or that nobody said when somebody should have. */
function Here({ school: { asOf, counted, here, lateAt } }: { school: SeenTownSchool }) {
  const t = useExtracted();
  const now = useNow(asOf);

  if (here) {
    return (
      <p className="flex flex-col gap-1">
        <BigQuantity className="text-2xl">
          {t({
            description: "How many students are at school today, of how many were expected.",
            message: "{here, number} of {of, number}",
            values: { here: here.here, of: here.of },
          })}
        </BigQuantity>
        <span className="text-muted-foreground text-sm">
          {t({
            description: "Under how many students are at school. Not every class has said yet.",
            message:
              "{count, plural, one {here, in the one class counted so far} other {here, in the # classes counted so far}}",
            values: { count: counted },
          })}
        </span>
      </p>
    );
  }

  return lateAt !== null && Date.parse(lateAt) <= now && <Need>{t("Attendance not taken")}</Need>;
}

/** A school's day and its classes, from the first grade on, each with how many study in it and who came. */
export function SchoolClasses({ school }: { school: SeenTownSchool }) {
  const t = useExtracted();
  const language = useAppLocale();
  const count = useStudentCount();
  const { classes, grades, languages } = school;
  const order = grades.map(({ key }) => key);

  const nameGrades = (keys: readonly string[]) =>
    grades
      .filter(({ key }) => keys.includes(key))
      .map(({ name }) => readName({ language, languages, name }))
      .join(", ");

  return (
    <PageSection className="gap-5">
      <Here school={school} />
      {classes.length > 0 ? (
        <ListGroup>
          {classes
            .toSorted(
              (a, b) => order.indexOf(a.gradeKeys[0] ?? "") - order.indexOf(b.gradeKeys[0] ?? ""),
            )
            .map(({ gradeKeys, here, id, name, students }) => (
              <ListRow key={id}>
                <ListRowContent>
                  <ListRowTitle>{name}</ListRowTitle>
                  <ListRowDescription>
                    {[nameGrades(gradeKeys), students && count(students)]
                      .filter(Boolean)
                      .join(" · ")}
                  </ListRowDescription>
                </ListRowContent>
                {here && <CameToday came={here} />}
                {students === null && (
                  <ListRowTrailing className="font-sans">
                    {t("Too few students to say")}
                  </ListRowTrailing>
                )}
              </ListRow>
            ))}
        </ListGroup>
      ) : (
        <Need>
          {t({
            description: "[school-need] A school that brought no list of its students yet.",
            message: "No students yet",
          })}
        </Need>
      )}
    </PageSection>
  );
}
