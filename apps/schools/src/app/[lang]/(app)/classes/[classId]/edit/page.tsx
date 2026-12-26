import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassSetup } from "@/components/classes/class-setup";
import { toClassView, toPerson } from "@/components/classes/to-class-view";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { canKeepClasses } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getClassSetup, getTeachers } from "@zoonk/core/schools/classes/get-classes";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Skeleton } from "@zoonk/ui/components/skeleton";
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

async function readSetup({ params }: Params) {
  const { classId } = await params;
  return isUuid(classId) ? getClassSetup({ classId }) : null;
}

async function ClassName(props: Params) {
  const answer = await readSetup(props);
  return answer?.status === "ready" && answer.data.name;
}

/** Its school comes from the class, whichever one the menu shows. */
async function Setup(props: Params) {
  const [language, person, answer] = await Promise.all([
    getAppLocale(),
    getSignedInPerson(),
    readSetup(props),
  ]);

  if (!person) {
    return <SignInGate next="/classes" />;
  }

  const setup = answer ? readyOrMissing(answer) : notFound();
  const areas = await getMyAreas({ schoolId: setup.schoolId });

  // A closed year is read, never set up.
  if (!canKeepClasses(areas) || setup.year.state === "closed") {
    notFound();
  }

  const { teachers } = readyOrMissing(await getTeachers({ schoolId: setup.schoolId }));

  return (
    <ClassSetup
      schoolClass={toClassView({
        isAlone: setup.isAlone,
        language,
        seesKeys: areas.keys !== undefined,
        setup,
      })}
      teachers={teachers.map((teacher) => toPerson(teacher))}
    />
  );
}

export default async function ClassSetupPage({ params }: Params) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{
        href: "/classes",
        label: t({ description: "The groups of students a school teaches.", message: "Classes" }),
      }}
      measure="column"
      title={
        <Suspense fallback={<PendingTitle />}>
          <ClassName params={params} />
        </Suspense>
      }
    >
      <Suspense
        fallback={<ListSkeleton trailing={<Skeleton className="h-3.5 w-20 rounded-sm" />} />}
      >
        <Setup params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}
