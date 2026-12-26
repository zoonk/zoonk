import { SignInGate } from "@/components/app/sign-in-gate";
import { HelperSettings } from "@/components/settings/helper-settings";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getHelperSettings } from "@zoonk/core/schools/schools/get-safety-settings";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Who students can ask for") };
}

async function Helpers() {
  const [person, current] = await Promise.all([getSignedInPerson(), getCurrentSchool()]);

  if (!person) {
    return <SignInGate next="/settings/talk" />;
  }

  if (current?.areas.settings !== "change") {
    notFound();
  }

  const schoolId = current.school.id;
  const settings = readyOrMissing(await getHelperSettings({ schoolId }));
  return <HelperSettings key={schoolId} schoolId={schoolId} settings={settings} />;
}

export default async function HelperSettingsPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/settings", label: t("Settings") }}
      className="gap-9"
      measure="column"
      title={t("Who students can ask for")}
    >
      <Suspense fallback={<ListSkeleton />}>
        <Helpers />
      </Suspense>
    </PlaceChildPage>
  );
}
