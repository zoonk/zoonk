"use client";

import { getTownSchoolPath } from "@/lib/town-paths";
import { type TownSchools as Town, type TownSchool } from "@zoonk/core/schools/town/get-town";
import {
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useExtracted } from "next-intl";
import { Need } from "../app/need";
import { SchoolCrest } from "../class/school-crest";
import { CameToday } from "../today/came-today";
import { DayList } from "../today/day-list";
import { useNow } from "../today/use-now";
import { useSchoolNeed } from "./use-school-need";
import { useStudentCount } from "./use-student-count";

function SchoolRow({ need, school }: { need: string | null; school: TownSchool }) {
  const t = useExtracted();
  const count = useStudentCount();
  const { here, id, name, start, students } = school;
  const isPartial = here !== null && students !== null && here.of < students;

  return (
    <ListRowLink href={getTownSchoolPath(id)}>
      <ListRowLeading>
        <SchoolCrest className="size-8" school={school} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
        {need && <Need>{need}</Need>}
        {!need && start === "ready" && (
          <ListRowDescription>
            {isPartial
              ? t({
                  description:
                    "On a school of a town, while only some of its classes took attendance: how many of its students they have.",
                  message: "{counted, number} of {students, number} students counted so far",
                  values: { counted: here.of, students },
                })
              : count(students)}
          </ListRowDescription>
        )}
      </ListRowContent>
      {here && <CameToday came={here} />}
    </ListRowLink>
  );
}

/** Every school of a town, by name: how many study there, who came today and what it needs its office for. */
export function TownSchools({
  town: { asOf, schools },
  uninvitedIds,
}: {
  town: Town;
  /** The ones nobody was invited to run yet. */
  uninvitedIds: readonly string[];
}) {
  const t = useExtracted();
  const now = useNow(asOf);
  const findNeed = useSchoolNeed();

  return (
    <div className="flex flex-col gap-5">
      <DayList
        rows={schools.map((school) => {
          const need = findNeed({ now, school, uninvitedIds });

          return {
            children: <SchoolRow need={need} school={school} />,
            hasNeed: need !== null,
            key: school.id,
            name: school.name,
          };
        })}
        words={{
          find: t("Find a school by name"),
          needs: (count) =>
            t({
              description: "Shows only the schools that need something from their town's office.",
              message: "{count, plural, one {# school to look at} other {# schools to look at}}",
              values: { count },
            }),
          nothing: t("No school by that name"),
          placeholder: t("School name"),
        }}
      />
    </div>
  );
}
