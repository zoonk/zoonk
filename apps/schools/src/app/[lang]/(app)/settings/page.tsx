import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { SettingsList, SettingsListSkeleton } from "@/components/settings/settings-list";
import { canOpenSettings } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Settings") };
}

async function Settings() {
  const [person, current] = await Promise.all([getSignedInPerson(), getCurrentSchool()]);

  if (!person) {
    return <SignInGate next="/settings" />;
  }

  return current && canOpenSettings(current.areas) ? (
    <SettingsList areas={current.areas} school={current.school.name} />
  ) : (
    notFound()
  );
}

export default async function SettingsPage() {
  const t = await getExtracted();

  return (
    <SchoolRootPage measure="column" title={t("Settings")}>
      <Suspense fallback={<SettingsListSkeleton />}>
        <Settings />
      </Suspense>
    </SchoolRootPage>
  );
}
