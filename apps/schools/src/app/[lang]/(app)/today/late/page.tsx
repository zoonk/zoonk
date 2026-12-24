import { SignInGate } from "@/components/app/sign-in-gate";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { LateAttendanceList } from "@/components/today/late-attendance";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getLateAttendance } from "@zoonk/core/schools/attendance/get-attendance";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/today/late">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Attendance that came late") };
}

async function Late({ searchParams }: Pick<Props, "searchParams">) {
  const { school } = await searchParams;

  if (!isUuid(school)) {
    return notFound();
  }

  const answer = await getLateAttendance({ schoolId: school });

  return answer.status === "signedOut" ? (
    <SignInGate next="/today" />
  ) : (
    <LateAttendanceList schoolId={school} sent={readyOrMissing(answer)} />
  );
}

export default async function LateAttendancePage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      title={t("Attendance that came late")}
    >
      <Suspense fallback={<ListSkeleton />}>
        <Late searchParams={searchParams} />
      </Suspense>
    </PlaceChildPage>
  );
}
