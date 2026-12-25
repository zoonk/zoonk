import { SignInGate } from "@/components/app/sign-in-gate";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { TestScreen } from "@/components/tests/test-screen";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getTestPath } from "@/lib/school-paths";
import { getClassesForTest, getTest } from "@zoonk/core/schools/tests/get-test";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/tests/[assignmentId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[school-test] A test a teacher gives a class.",
      id: "schoolTest",
      message: "Test",
    }),
  };
}

async function Test({ params }: Props) {
  const { assignmentId } = await params;

  if (!isUuid(assignmentId)) {
    notFound();
  }

  const [answer, classes] = await Promise.all([
    getTest(assignmentId),
    getClassesForTest(assignmentId),
  ]);

  return answer.status === "signedOut" ? (
    <SignInGate next={getTestPath(assignmentId)} />
  ) : (
    <TestScreen
      assignmentId={assignmentId}
      classes={classes}
      test={readyOrMissing(answer) ?? notFound()}
    />
  );
}

export default async function TestPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage back={{ href: "/classes", label: t("Classes") }} title={<PendingTitle />}>
          <ListSkeleton />
        </PlaceChildPage>
      }
    >
      <Test {...props} />
    </Suspense>
  );
}
