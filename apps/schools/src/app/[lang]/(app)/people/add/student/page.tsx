import { SchoolOnly } from "@/components/app/school-only";
import { WaitingPage } from "@/components/app/waiting-page";
import { AddStudent } from "@/components/school/add-student";
import { type CurrentSchool } from "@/lib/current-school";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassChoices } from "@zoonk/core/schools/people/get-people";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Add a student") };
}

type Props = PageProps<"/[lang]/people/add/student">;

async function Add({
  school,
  searchParams,
}: Pick<CurrentSchool, "school"> & Pick<Props, "searchParams">) {
  const [answer, query] = await Promise.all([
    getClassChoices({ schoolId: school.id }),
    searchParams,
  ]);

  return (
    <AddStudent
      classes={readyOrMissing(answer)}
      key={school.id}
      school={school}
      startsIn={readId(query.class)}
    />
  );
}

export default function AddStudentPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<WaitingPage from="today" />}>
      <SchoolOnly can={({ people }) => people === "change"} next="/people/add/student">
        {({ school }) => <Add school={school} searchParams={searchParams} />}
      </SchoolOnly>
    </Suspense>
  );
}
