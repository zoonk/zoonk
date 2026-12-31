import { SchoolOnly } from "@/components/app/school-only";
import { AddDoors } from "@/components/school/add-doors";
import { canAddAnyone } from "@/components/school/add-link";
import { type CurrentSchool } from "@/lib/current-school";
import { getTeachingChoices } from "@zoonk/core/schools/classes/get-classes";
import { getLastImport } from "@zoonk/core/schools/imports/get-import";
import { getPeople } from "@zoonk/core/schools/people/get-people";
import { getRoles } from "@zoonk/core/schools/roles/get-access";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/people/add">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();
  return t({ description: "Asks whom somebody adds to a school.", message: "Who are you adding?" });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Add({
  areas,
  school: { hasFamilies, id: schoolId, keepsRecords },
  searchParams,
}: CurrentSchool & Pick<Props, "searchParams">) {
  const { who } = await searchParams;
  const keepsStaff = areas.roles === "change";
  const keepsPeople = areas.people === "change";

  const ask = { query: "", schoolId, skip: 0 };

  const [choices, roles, last, ...known] = await Promise.all([
    keepsStaff ? getTeachingChoices({ schoolId }) : null,
    keepsStaff ? getRoles({ schoolId }) : null,
    keepsPeople ? getLastImport({ schoolId }) : null,
    getPeople({ ...ask, kind: "families" }),
    getPeople({ ...ask, kind: "staff" }),
    getPeople({ ...ask, kind: "students" }),
  ]);

  const [adult, staff, student] = known.map((answer) =>
    answer.status === "ready" ? answer.data.people[0] : undefined,
  );

  return (
    <AddDoors
      adds={{
        adult: areas.contacts === "change" && hasFamilies && keepsRecords,
        staff: roles?.status === "ready",
        student: keepsPeople,
      }}
      choices={choices?.status === "ready" ? choices.data.classes : []}
      known={{ adult, staff, student }}
      last={last?.status === "ready" ? last.data : null}
      roles={
        roles?.status === "ready"
          ? roles.data.roles.map(({ name, reach, role }) => ({ name, reach, role }))
          : []
      }
      schoolId={schoolId}
      startsWith={who === "staff" && keepsStaff ? "staff" : null}
    />
  );
}

export default async function AddPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{
        href: "/people",
        label: t({
          description: "[school] Everybody at a school: its classes, students, families and staff.",
          message: "School",
        }),
      }}
      title={await getTitle()}
    >
      <Suspense fallback={<Skeleton className="h-48 rounded-xl" />}>
        <SchoolOnly can={(areas) => canAddAnyone({ areas })} next="/people/add">
          {(current) => <Add {...current} searchParams={searchParams} />}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
