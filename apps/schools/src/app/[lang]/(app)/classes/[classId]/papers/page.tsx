import { SignInGate } from "@/components/app/sign-in-gate";
import { PapersScreen } from "@/components/marks/papers-screen";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getPapersPath } from "@/lib/school-paths";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { getPapers } from "@zoonk/core/schools/marks/get-marks";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/papers">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Report cards") };
}

async function Papers({ params }: Props) {
  const { classId } = await params;
  const answer = await getPapers({ classId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getPapersPath(classId)} />;
  }

  const papers = readyOrMissing(answer);
  const listed = papers.mayPrintAll ? await getClasses({ schoolId: papers.schoolId }) : null;

  const allClassIds =
    listed?.status === "ready" ? listed.data.classes.map(({ id }) => id) : [classId];

  return <PapersScreen allClassIds={allClassIds} papers={papers} />;
}

export default async function PapersPage(props: Props) {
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
      <Papers {...props} />
    </Suspense>
  );
}
