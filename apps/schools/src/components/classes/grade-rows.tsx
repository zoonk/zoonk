"use client";

import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useExtracted } from "next-intl";
import { type Grade, GradePick } from "./grade-pick";

/** By a student's id. Whoever isn't in it has none yet. */
export type PickedGrades = Readonly<Record<string, string>>;

/** Each student of a class of several grades with theirs, and one pick for everyone who has none yet. */
export function GradeRows({
  grades,
  onChange,
  picked,
  students,
}: {
  grades: readonly Grade[];
  onChange: (picked: PickedGrades) => void;
  picked: PickedGrades;
  students: readonly { id: string; name: string }[];
}) {
  const t = useExtracted();

  const everyone = t({
    description:
      "First line of a list of students, beside a box that gives one grade to all who have none yet.",
    message: "Everyone with no grade yet",
  });

  const left = students.filter(({ id }) => !picked[id]);

  return (
    <ListGroup>
      {students.length > 1 && (
        <ListRow className="items-center">
          <ListRowContent className="py-2.5">
            <ListRowTitle className="text-muted-foreground">{everyone}</ListRowTitle>
          </ListRowContent>
          <GradePick
            disabled={left.length === 0}
            grades={grades}
            label={everyone}
            onPick={(grade) =>
              onChange({ ...picked, ...Object.fromEntries(left.map(({ id }) => [id, grade])) })
            }
            value=""
          />
        </ListRow>
      )}
      {students.map(({ id, name }) => (
        <ListRow className="items-center" key={id}>
          <ListRowContent className="py-2.5">
            <ListRowTitle>{name}</ListRowTitle>
          </ListRowContent>
          <GradePick
            grades={grades}
            label={t("The grade of {name}", { name })}
            onPick={(grade) => onChange({ ...picked, [id]: grade })}
            value={picked[id] ?? ""}
          />
        </ListRow>
      ))}
    </ListGroup>
  );
}
