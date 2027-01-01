import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassPageSkeleton } from "@/components/class/class-page-skeleton";
import { readClassView } from "@/components/classes/read-class-view";
import { SetupDoors } from "@/components/classes/setup-doors";
import { getClassSetupPath } from "@/lib/class-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath } from "@/lib/school-paths";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Params = Pick<PageProps<"/[lang]/classes/[classId]/edit">, "params">;

async function getTitle() {
  const t = await getExtracted();

  return t({ description: "Opens what a class is set up with.", message: "Change the class" });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Setup({ params }: Params) {
  const [title, person, { classId }] = await Promise.all([getTitle(), getSignedInPerson(), params]);

  if (!person) {
    return <SignInGate next={getClassSetupPath(classId)} />;
  }

  const schoolClass = await readClassView(classId);
  const { may, students } = readyOrMissing(await getClass({ classId }));

  return (
    <PlaceChildPage back={{ href: getClassPath(classId), label: schoolClass.name }} title={title}>
      <SetupDoors schoolClass={schoolClass} seesKeys={may.seeKeys} students={students} />
    </PlaceChildPage>
  );
}

export default function ClassSetupPage({ params }: Params) {
  return (
    <Suspense fallback={<ClassPageSkeleton />}>
      <Setup params={params} />
    </Suspense>
  );
}
