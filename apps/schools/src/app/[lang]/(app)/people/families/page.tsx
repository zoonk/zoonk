import { SchoolOnly } from "@/components/app/school-only";
import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { AddLink } from "@/components/school/add-link";
import { AdultTiles } from "@/components/school/adult-tiles";
import { ClassRow, pickClass } from "@/components/school/class-row";
import { type CurrentSchool, getCurrentSchool } from "@/lib/current-school";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { getPeople } from "@zoonk/core/schools/people/get-people";
import { getFamiliesLeft } from "@zoonk/core/schools/roles/get-access";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/people/families">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Families") };
}

/** How many of a class's families have no way in yet, for whoever invites them. */
async function FamiliesOut({
  classId,
  name,
  schoolId,
  students,
}: {
  classId: string;
  name: string;
  schoolId: string;
  students: number;
}) {
  const [t, left] = await Promise.all([getExtracted(), getFamiliesLeft({ schoolId })]);
  const own = left.status === "ready" ? left.data.find(({ id }) => id === classId) : undefined;

  return own && own.notIn > 0 ? (
    <CoverShelf>
      <SchoolCover
        actions={
          <EnterLink href={`/people/invite?class=${classId}`} size="lg">
            {t({
              description: "[button] Opens the families of a class who have no way in yet.",
              message: "{count, plural, one {Invite # family} other {Invite # families}}",
              values: { count: own.notIn },
            })}
          </EnterLink>
        }
        line={name}
        picture={getKindPicture("message")}
        title={t("{count, number} of {all, number} families are in", {
          all: students,
          count: Math.max(0, students - own.notIn),
        })}
      />
    </CoverShelf>
  ) : null;
}

async function Families({
  areas,
  school: { id: schoolId },
  searchParams,
}: CurrentSchool & Pick<Props, "searchParams">) {
  const [t, params, classes] = await Promise.all([
    getExtracted(),
    searchParams,
    getClasses({ schoolId }),
  ]);

  const data = readyOrMissing(classes);
  const picked = pickClass({ data, id: readId(params.class) });

  const { people } = readyOrMissing(
    await getPeople({ classId: picked?.id, kind: "families", query: "", schoolId, skip: 0 }),
  );

  return (
    <>
      {picked && <ClassRow data={data} path="/people/families" pickedId={picked.id} />}
      {picked && areas.contacts === "change" && (
        <FamiliesOut
          classId={picked.id}
          name={picked.name}
          schoolId={schoolId}
          students={picked.students}
        />
      )}
      {people.length > 0 && (
        <AdultTiles
          label={t("Families")}
          people={people.map(({ about, id, name }) => ({ id, line: about.join(", "), name }))}
        />
      )}
    </>
  );
}

async function Add() {
  const current = await getCurrentSchool();
  return current?.areas.contacts === "change" ? <AddLink /> : null;
}

export default async function FamiliesPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      action={
        <Suspense fallback={null}>
          <Add />
        </Suspense>
      }
      back={{
        href: "/people",
        label: t({
          description: "[school] Everybody at a school: its classes, students, families and staff.",
          message: "School",
        }),
      }}
      title={t("Families")}
    >
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <SchoolOnly
          can={({ people }, { hasFamilies, keepsRecords }) =>
            people !== undefined && hasFamilies && keepsRecords
          }
          next="/people/families"
        >
          {(current) => <Families {...current} searchParams={searchParams} />}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
