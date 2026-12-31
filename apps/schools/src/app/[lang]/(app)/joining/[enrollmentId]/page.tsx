import { SignInGate } from "@/components/app/sign-in-gate";
import { NewcomerView } from "@/components/newcomer/newcomer-view";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getNewcomerPath } from "@/lib/school-paths";
import { getNewcomer } from "@zoonk/core/schools/day/get-day";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/joining/[enrollmentId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("New student") };
}

async function Newcomer({ params }: Props) {
  const { enrollmentId } = await params;

  if (!isUuid(enrollmentId)) {
    notFound();
  }

  const answer = await getNewcomer({ enrollmentId });

  return answer.status === "signedOut" ? (
    <SignInGate next={getNewcomerPath(enrollmentId)} />
  ) : (
    <NewcomerView enrollmentId={enrollmentId} newcomer={readyOrMissing(answer)} />
  );
}

export default async function NewcomerPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage back={{ href: "/today", label: t("Today") }} title={<PendingTitle />}>
          {null}
        </PlaceChildPage>
      }
    >
      <Newcomer {...props} />
    </Suspense>
  );
}
