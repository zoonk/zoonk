import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { TestScreen } from "@/components/tests/test-screen";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getTestPath } from "@/lib/school-paths";
import { getClassesForTest, getTest } from "@zoonk/core/schools/tests/get-test";
import { isUuid } from "@zoonk/utils/uuid";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/tests/[assignmentId]">;

export { getTestMetadata as generateMetadata } from "@/lib/tests/test-metadata";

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
    <ListPage back={{ href: "/classes", label: t("Classes") }}>
      <Test {...props} />
    </ListPage>
  );
}
