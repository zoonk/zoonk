import { SignInGate } from "@/components/app/sign-in-gate";
import { QuietHours } from "@/components/settings/quiet-hours";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getQuietHours } from "@zoonk/core/schools/messages/get-messages";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Messages to families") };
}

async function Hours() {
  const [person, current] = await Promise.all([getSignedInPerson(), getCurrentSchool()]);

  if (!person) {
    return <SignInGate next="/settings/messages" />;
  }

  if (current?.areas.settings !== "change") {
    notFound();
  }

  const schoolId = current.school.id;
  const { quietHours } = readyOrMissing(await getQuietHours({ schoolId }));
  return <QuietHours hours={quietHours} key={schoolId} schoolId={schoolId} />;
}

export default async function MessageSettingsPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/settings", label: t("Settings") }}
      className="gap-9"
      measure="column"
      title={t("Messages to families")}
    >
      <Suspense fallback={<ListSkeleton />}>
        <Hours />
      </Suspense>
    </PlaceChildPage>
  );
}
