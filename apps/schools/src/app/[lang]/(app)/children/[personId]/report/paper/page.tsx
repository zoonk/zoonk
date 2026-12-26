import { SignInGate } from "@/components/app/sign-in-gate";
import { OfficialPaper } from "@/components/family/official-paper";
import { getReportPath } from "@/lib/family-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSharedMarks } from "@zoonk/core/schools/marks/get-marks";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/children/[personId]/report/paper">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A family's page about one child.", message: "Your child" }) };
}

async function Paper({ params }: Pick<Props, "params">) {
  const { personId } = await params;

  if (!isUuid(personId)) {
    notFound();
  }

  const answer = await getSharedMarks({ personId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getReportPath(personId)} />;
  }

  const marks = readyOrMissing(answer) ?? notFound();
  return <OfficialPaper backTo={getReportPath(personId)} marks={marks} />;
}

export default function PaperPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <PlaceChildPage back={{ href: "/today", label: "" }} title={<PendingTitle />}>
          <Skeleton aria-hidden="true" className="aspect-3/4 rounded-lg" />
        </PlaceChildPage>
      }
    >
      <Paper params={params} />
    </Suspense>
  );
}
