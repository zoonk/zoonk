import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassPageSkeleton } from "@/components/class/class-page-skeleton";
import { readClassSetup } from "@/components/classes/read-class-setup";
import { SetupDoors } from "@/components/classes/setup-doors";
import { toClassView } from "@/components/classes/to-class-view";
import { getClassSetupPath } from "@/lib/class-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath } from "@/lib/school-paths";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Params = Pick<PageProps<"/[lang]/classes/[classId]/edit">, "params">;

async function getTitle() {
  const t = await getExtracted();

  return t({
    description: "Opens a class's students, subjects, hours, logins, name and room.",
    message: "Change the class",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Setup({ params }: Params) {
  const [title, language, person, { classId }] = await Promise.all([
    getTitle(),
    getAppLocale(),
    getSignedInPerson(),
    params,
  ]);

  if (!person) {
    return <SignInGate next={getClassSetupPath(classId)} />;
  }

  const setup = await readClassSetup(classId);
  const { may, students } = readyOrMissing(await getClass({ classId }));

  return (
    <PlaceChildPage back={{ href: getClassPath(classId), label: setup.name }} title={title}>
      <SetupDoors
        schoolClass={toClassView({ language, setup })}
        seesKeys={may.seeKeys}
        students={students}
      />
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
