import { SignInGate } from "@/components/app/sign-in-gate";
import { CouncilScreen } from "@/components/marks/council-screen";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getCouncilPath } from "@/lib/school-paths";
import { getCouncil } from "@zoonk/core/schools/marks/get-marks";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/council">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "Teachers who decide a student's year together.",
      message: "Teachers’ council",
    }),
  };
}

async function Council({ params }: Props) {
  const [language, { classId }] = await Promise.all([getAppLocale(), params]);
  const answer = await getCouncil({ classId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getCouncilPath(classId)} />;
  }

  // Where nobody decides together there's no such page.
  const council = readyOrMissing(answer) ?? notFound();
  const words = await getSchoolWords({ language, schoolId: council.schoolId });
  return <CouncilScreen council={council} words={words ?? notFound()} />;
}

export default async function CouncilPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage
          back={{
            href: "/classes",
            label: t({
              description: "The groups of students a school teaches.",
              message: "Classes",
            }),
          }}
          title={<PendingTitle />}
        >
          <ListSkeleton />
        </PlaceChildPage>
      }
    >
      <Council {...props} />
    </Suspense>
  );
}
