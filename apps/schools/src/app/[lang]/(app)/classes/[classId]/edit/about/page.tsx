import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { ClassSetup } from "@/components/classes/class-setup";
import { readClassView } from "@/components/classes/read-class-view";
import { getClassAboutPath, getClassSetupPath } from "@/lib/class-paths";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Params = Pick<PageProps<"/[lang]/classes/[classId]/edit/about">, "params">;

async function getTitle() {
  const t = await getExtracted();

  return t({
    description: "Opens a class's name, its grades and what its room has.",
    message: "Name and room",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function About({ params }: Params) {
  const [t, title, person, { classId }] = await Promise.all([
    getExtracted(),
    getTitle(),
    getSignedInPerson(),
    params,
  ]);

  if (!person) {
    return <SignInGate next={getClassAboutPath(classId)} />;
  }

  const schoolClass = await readClassView(classId);

  return (
    <PlaceChildPage
      back={{
        href: getClassSetupPath(classId),
        label: t({
          description: "Opens what a class is set up with.",
          message: "Change the class",
        }),
      }}
      measure="column"
      title={title}
    >
      <ClassSetup schoolClass={schoolClass} />
    </PlaceChildPage>
  );
}

export default function ClassAboutPage({ params }: Params) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <About params={params} />
    </Suspense>
  );
}
