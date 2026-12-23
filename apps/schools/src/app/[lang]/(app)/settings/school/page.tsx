import { SignInGate } from "@/components/app/sign-in-gate";
import { LookForm, LookFormSkeleton } from "@/components/settings/look-form";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getSchoolLook } from "@zoonk/core/schools/schools/get-school-look";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your school") };
}

async function Look() {
  const [person, current] = await Promise.all([getSignedInPerson(), getCurrentSchool()]);

  if (!person) {
    return <SignInGate next="/settings/school" />;
  }

  if (current?.areas.settings !== "change") {
    notFound();
  }

  const schoolId = current.school.id;
  const look = readyOrMissing(await getSchoolLook({ schoolId }));
  return <LookForm key={schoolId} look={look} schoolId={schoolId} />;
}

export default async function SchoolLookPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/settings", label: t("Settings") }}
      measure="column"
      title={t("Your school")}
    >
      <Suspense fallback={<LookFormSkeleton />}>
        <Look />
      </Suspense>
    </PlaceChildPage>
  );
}
