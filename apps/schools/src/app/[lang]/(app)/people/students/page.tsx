import { StudentTiles } from "@/components/look/student-tiles";
import { ClassRow, pickClass } from "@/components/school/class-row";
import { PeoplePage } from "@/components/school/people-page";
import { type CurrentSchool } from "@/lib/current-school";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getStudentPath } from "@/lib/school-paths";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { getPeople } from "@zoonk/core/schools/people/get-people";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/people/students">;

const NO_ALERTS: readonly string[] = [];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Students") };
}

/** One class of a school at a time, so 1,800 students are never one list. */
async function Students({
  school: { id: schoolId },
  searchParams,
}: Pick<CurrentSchool, "school"> & Pick<Props, "searchParams">) {
  const [t, params, classes] = await Promise.all([
    getExtracted(),
    searchParams,
    getClasses({ schoolId }),
  ]);

  const data = readyOrMissing(classes);
  const picked = pickClass({ data, id: readId(params.class) });

  const { people } = readyOrMissing(
    await getPeople({ classId: picked?.id, kind: "students", query: "", schoolId, skip: 0 }),
  );

  return (
    <>
      {picked && <ClassRow data={data} path="/people/students" pickedId={picked.id} />}
      {people.length > 0 ? (
        <StudentTiles
          label={picked?.name ?? t("Students")}
          students={people.map(({ id, name }) => ({
            alerts: NO_ALERTS,
            href: getStudentPath(id),
            name: { full: name, short: name },
            personId: id,
          }))}
        />
      ) : (
        <p className="text-muted-foreground text-sm">{t("No students yet")}</p>
      )}
    </>
  );
}

export default async function StudentsPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PeoplePage
      add={{ can: (areas) => areas.people === "change" }}
      can={({ people }) => people !== undefined}
      next="/people/students"
      title={t("Students")}
    >
      {({ school }) => <Students school={school} searchParams={searchParams} />}
    </PeoplePage>
  );
}
