import { SignInGate } from "@/components/app/sign-in-gate";
import { NoteSettings } from "@/components/settings/note-settings";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getNoteSettings } from "@zoonk/core/schools/schools/get-safety-settings";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "A school's settings: the few choices of a note a teacher writes with one tap.",
      message: "Quick notes",
    }),
  };
}

async function Notes() {
  const [person, current] = await Promise.all([getSignedInPerson(), getCurrentSchool()]);

  if (!person) {
    return <SignInGate next="/settings/notes" />;
  }

  if (current?.areas.settings !== "change") {
    notFound();
  }

  const schoolId = current.school.id;
  const settings = readyOrMissing(await getNoteSettings({ schoolId }));
  return <NoteSettings key={schoolId} schoolId={schoolId} settings={settings} />;
}

export default async function NoteSettingsPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/settings", label: t("Settings") }}
      className="gap-9"
      measure="column"
      title={t({
        description:
          "A school's settings: the few choices of a note a teacher writes with one tap.",
        message: "Quick notes",
      })}
    >
      <Suspense fallback={<ListSkeleton />}>
        <Notes />
      </Suspense>
    </PlaceChildPage>
  );
}
