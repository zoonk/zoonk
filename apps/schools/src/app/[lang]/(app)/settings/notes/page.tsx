import { SchoolOnly } from "@/components/app/school-only";
import { NoteSettings } from "@/components/settings/note-settings";
import { SettingsPage } from "@/components/settings/settings-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { canChangeRules } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getNoteSettings } from "@zoonk/core/schools/schools/get-safety-settings";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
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

async function Notes({ schoolId }: { schoolId: string }) {
  const settings = readyOrMissing(await getNoteSettings({ schoolId }));
  return <NoteSettings key={schoolId} schoolId={schoolId} settings={settings} />;
}

export default async function NoteSettingsPage() {
  const t = await getExtracted();

  return (
    <SettingsPage
      back={{ href: "/settings/students", label: t("Students") }}
      title={t({
        description:
          "A school's settings: the few choices of a note a teacher writes with one tap.",
        message: "Quick notes",
      })}
    >
      <Suspense fallback={<ListSkeleton />}>
        <SchoolOnly can={canChangeRules} next="/settings/notes">
          {({ school }) => <Notes schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
