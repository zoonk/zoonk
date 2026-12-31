import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getTestPath } from "@/lib/school-paths";
import { type TestPage, getTest } from "@zoonk/core/schools/tests/get-test";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { isUuid } from "@zoonk/utils/uuid";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type ResultPageProps = {
  children: (test: TestPage, assignmentId: string) => React.ReactNode;
  /** Its own address, which signing in comes back to. */
  getPath: (assignmentId: string) => string;
  params: Promise<{ assignmentId: string }>;
  title: string;
};

async function Result({ children, getPath, params, title }: ResultPageProps) {
  const { assignmentId } = await params;

  if (!isUuid(assignmentId)) {
    notFound();
  }

  const answer = await getTest(assignmentId);

  if (answer.status === "signedOut") {
    return <SignInGate next={getPath(assignmentId)} />;
  }

  const test = readyOrMissing(answer) ?? notFound();

  if (!test.isGiven) {
    notFound();
  }

  return (
    <PlaceChildPage back={{ href: getTestPath(assignmentId), label: test.title }} title={title}>
      {children(test, assignmentId)}
    </PlaceChildPage>
  );
}

/** One side of how a class did in a test, opened from its result. */
export function ResultPage(props: ResultPageProps) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Result {...props} />
    </Suspense>
  );
}
