import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { ClassSetup } from "@/components/classes/class-setup";
import { readClassSetup } from "@/components/classes/read-class-setup";
import { toClassView } from "@/components/classes/to-class-view";
import { getClassAboutPath, getClassSetupPath } from "@/lib/class-paths";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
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
  const [title, language, person, { classId }] = await Promise.all([
    getTitle(),
    getAppLocale(),
    getSignedInPerson(),
    params,
  ]);

  if (!person) {
    return <SignInGate next={getClassAboutPath(classId)} />;
  }

  const setup = await readClassSetup(classId);

  return (
    <PlaceChildPage
      back={{ href: getClassSetupPath(classId), label: setup.name }}
      measure="column"
      title={title}
    >
      <ClassSetup schoolClass={toClassView({ language, setup })} />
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
