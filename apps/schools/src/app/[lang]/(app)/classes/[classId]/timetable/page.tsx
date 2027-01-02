import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { readClassView } from "@/components/classes/read-class-view";
import { Timetable } from "@/components/classes/timetable";
import { getClassSetupPath, getTimetablePath } from "@/lib/class-paths";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Params = Pick<PageProps<"/[lang]/classes/[classId]/timetable">, "params">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[class-times] When a class has its lessons.",
      id: "classHours",
      message: "Hours",
    }),
  };
}

async function ClassTimetable({ params }: Params) {
  const [person, { classId }] = await Promise.all([getSignedInPerson(), params]);

  if (!person) {
    return <SignInGate next={getTimetablePath(classId)} />;
  }

  const [t, schoolClass] = await Promise.all([getExtracted(), readClassView(classId)]);

  return (
    <PlaceChildPage
      back={{
        href: getClassSetupPath(classId),
        label: t({
          description: "Opens what a class is set up with.",
          message: "Change the class",
        }),
      }}
      title={t({
        description: "[class-times] When a class has its lessons.",
        id: "classHours",
        message: "Hours",
      })}
    >
      <Timetable schoolClass={schoolClass} />
    </PlaceChildPage>
  );
}

export default function TimetablePage({ params }: Params) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <ClassTimetable params={params} />
    </Suspense>
  );
}
