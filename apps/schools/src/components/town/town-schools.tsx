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
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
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
        {start === "ready" && (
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
        {need && <Need>{need}</Need>}
      </ListRowContent>
      {here && <CameToday came={here} />}
    </ListRowLink>
  );
}

/** Everyone who's at school today, in the schools that said so far. */
function EveryoneHere({ schools }: { schools: readonly TownSchool[] }) {
  const t = useExtracted();
  const said = schools.flatMap(({ here }) => here ?? []);

  return said.length > 0 ? (
    <h2 className="flex flex-col gap-1">
      <BigQuantity className="text-2xl">
        {t({
          description: "How many students are at school today, of how many were expected.",
          message: "{here, number} of {of, number}",
          values: {
            here: said.reduce((sum, { here }) => sum + here, 0),
            of: said.reduce((sum, { of }) => sum + of, 0),
          },
        })}
      </BigQuantity>
      <span className="text-muted-foreground text-sm">
        {t({
          description:
            "Under how many of a town's students are at school. Not every school has said yet.",
          message:
            "{count, plural, one {here, in the one school counted so far} other {here, in the # schools counted so far}}",
          values: { count: said.length },
        })}
      </span>
    </h2>
  ) : (
    <PageSectionTitle>{t("Schools")}</PageSectionTitle>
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
    <PageSection className="gap-5">
      <EveryoneHere schools={schools} />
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
    </PageSection>
  );
}
