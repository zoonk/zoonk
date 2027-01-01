import { StudentTiles } from "@/components/look/student-tiles";
import { ClassRow } from "@/components/school/class-row";
import { PeoplePage } from "@/components/school/people-page";
import { readClassPeople } from "@/components/school/read-class-people";
import { type CurrentSchool } from "@/lib/current-school";
import { getStudentPath } from "@/lib/school-paths";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/people/students">;

const NO_ALERTS: readonly string[] = [];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Students") };
}

/** Each student of one class, by their face. */
async function Students({
  school: { id: schoolId },
  searchParams,
}: Pick<CurrentSchool, "school"> & Pick<Props, "searchParams">) {
  const [t, { data, people, picked }] = await Promise.all([
    getExtracted(),
    readClassPeople({ kind: "students", schoolId, searchParams }),
  ]);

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
