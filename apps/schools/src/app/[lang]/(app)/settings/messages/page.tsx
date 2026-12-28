import { SchoolOnly } from "@/components/app/school-only";
import { QuietHours } from "@/components/settings/quiet-hours";
import { SettingsPage } from "@/components/settings/settings-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { canChangeRules } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getQuietHours } from "@zoonk/core/schools/messages/get-messages";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Messages to families") };
}

async function Hours({ schoolId }: { schoolId: string }) {
  const { quietHours } = readyOrMissing(await getQuietHours({ schoolId }));
  return <QuietHours hours={quietHours} key={schoolId} schoolId={schoolId} />;
}

export default async function MessageSettingsPage() {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("Messages to families")}>
      <Suspense fallback={<ListSkeleton />}>
        <SchoolOnly can={canChangeRules} next="/settings/messages">
          {({ school }) => <Hours schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
