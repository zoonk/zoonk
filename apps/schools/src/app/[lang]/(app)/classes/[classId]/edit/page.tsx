import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { ClassSetup } from "@/components/classes/class-setup";
import { toClassView } from "@/components/classes/to-class-view";
import { canKeepClasses } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath } from "@/lib/school-paths";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getClassSetup } from "@zoonk/core/schools/classes/get-classes";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Params = Pick<PageProps<"/[lang]/classes/[classId]/edit">, "params">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "The page that sets up one class.", message: "Class setup" }) };
}

/** Its school comes from the class, whichever one the menu shows. */
async function Setup({ params }: Params) {
  const [t, language, person, { classId }] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getSignedInPerson(),
    params,
  ]);

  if (!person) {
    return <SignInGate next="/classes" />;
  }

  const setup = isUuid(classId) ? readyOrMissing(await getClassSetup({ classId })) : notFound();
  const areas = await getMyAreas({ schoolId: setup.schoolId });

  // A closed year is read, never set up.
  if (!canKeepClasses(areas) || setup.year.state === "closed") {
    notFound();
  }

  return (
    <PlaceChildPage
      back={{ href: getClassPath(classId), label: setup.name }}
      measure="column"
      title={t({ description: "The page that sets up one class.", message: "Class setup" })}
    >
      <ClassSetup schoolClass={toClassView({ language, setup })} />
    </PlaceChildPage>
  );
}

export default function ClassSetupPage({ params }: Params) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Setup params={params} />
    </Suspense>
  );
}
