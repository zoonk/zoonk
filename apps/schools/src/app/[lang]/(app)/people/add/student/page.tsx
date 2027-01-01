import { SchoolOnly } from "@/components/app/school-only";
import { WaitingPage } from "@/components/app/waiting-page";
import { AddStudent } from "@/components/school/add-student";
import { type CurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassChoices } from "@zoonk/core/schools/people/get-people";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Add a student") };
}

async function Add({ school }: Pick<CurrentSchool, "school">) {
  const classes = readyOrMissing(await getClassChoices({ schoolId: school.id }));
  return <AddStudent classes={classes} key={school.id} school={school} />;
}

export default function AddStudentPage() {
  return (
    <Suspense fallback={<WaitingPage from="today" />}>
      <SchoolOnly can={({ people }) => people === "change"} next="/people/add/student">
        {({ school }) => <Add school={school} />}
      </SchoolOnly>
    </Suspense>
  );
}
