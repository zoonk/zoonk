import { SignInGate } from "@/components/app/sign-in-gate";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { NotTaken } from "@/components/today/not-taken";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSchoolDay } from "@zoonk/core/schools/today/get-school-day";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/today/not-taken">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "Classes whose attendance nobody took yet.",
      message: "No attendance yet",
    }),
  };
}

async function Classes({ searchParams }: Pick<Props, "searchParams">) {
  const { school } = await searchParams;
  const answer = isUuid(school) ? await getSchoolDay({ schoolId: school }) : notFound();

  return answer.status === "signedOut" ? (
    <SignInGate next="/today" />
  ) : (
    <NotTaken day={readyOrMissing(answer)} />
  );
}

export default async function NotTakenPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      title={t({
        description: "Classes whose attendance nobody took yet.",
        message: "No attendance yet",
      })}
    >
      <Suspense fallback={<ListSkeleton />}>
        <Classes searchParams={searchParams} />
      </Suspense>
    </PlaceChildPage>
  );
}
