import { SignInGate } from "@/components/app/sign-in-gate";
import { PapersScreen } from "@/components/marks/papers-screen";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getPapersPath } from "@/lib/school-paths";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { getPapers } from "@zoonk/core/schools/marks/get-marks";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/papers">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Report cards") };
}

async function Papers({ params, searchParams }: Props) {
  const [language, { classId }, query] = await Promise.all([getAppLocale(), params, searchParams]);

  const answer = await getPapers({ classId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getPapersPath(classId)} />;
  }

  const papers = readyOrMissing(answer);
  const { schoolId } = papers;

  const [listed, words] = await Promise.all([
    papers.mayPrintAll ? getClasses({ schoolId }) : null,
    getSchoolWords({ language, schoolId }),
  ]);

  const allClassIds =
    listed?.status === "ready" ? listed.data.classes.map(({ id }) => id) : [classId];

  const firstPersonId = readId(query.for);

  return (
    <PapersScreen
      allClassIds={allClassIds}
      firstPersonId={firstPersonId}
      key={firstPersonId}
      papers={papers}
      words={words ?? notFound()}
    />
  );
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
