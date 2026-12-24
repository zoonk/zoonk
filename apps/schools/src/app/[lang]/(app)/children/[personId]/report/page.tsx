import { SignInGate } from "@/components/app/sign-in-gate";
import { ChildReport } from "@/components/family/child-report";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getChildPath, getReportPath } from "@/lib/school-paths";
import { getChildren, getReport } from "@zoonk/core/schools/families/get-family";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/children/[personId]/report">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A family's page about one child.", message: "Your child" }) };
}

async function Report({ params }: Pick<Props, "params">) {
  const { personId } = await params;

  if (!isUuid(personId)) {
    notFound();
  }

  const [answer, children] = await Promise.all([getReport({ personId }), getChildren()]);

  if (answer.status === "signedOut") {
    return <SignInGate next={getReportPath(personId)} />;
  }

  const child =
    children.status === "ready" ? children.data.find(({ id }) => id === personId) : undefined;

  // Before anything was shared there's no report to open, and nothing links here.
  const report = readyOrMissing(answer) ?? notFound();

  const wordsHere = child
    ? await getSchoolWords({ language: await getAppLocale(), schoolId: child.schoolId })
    : null;

  return (
    <ChildReport
      backTo={getChildPath(personId)}
      name={child?.name ?? ""}
      personId={personId}
      report={report}
      wordsHere={wordsHere}
    />
  );
}

export default async function ReportPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage
          back={{ href: "/today", label: t("Your child") }}
          measure="column"
          title={<PendingTitle />}
        >
          <Skeleton aria-hidden="true" className="h-60 rounded-2xl" />
        </PlaceChildPage>
      }
    >
      <Report params={params} />
    </Suspense>
  );
}
