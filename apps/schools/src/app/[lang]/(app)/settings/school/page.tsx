import { SchoolOnly } from "@/components/app/school-only";
import { LookForm, LookFormSkeleton } from "@/components/settings/look-form";
import { SettingPageLink } from "@/components/settings/setting-pages";
import { SettingsPage } from "@/components/settings/settings-page";
import { TownRow } from "@/components/settings/town-row";
import { canChangeRules } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSchoolLook } from "@zoonk/core/schools/schools/get-school-look";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("School") };
}

async function Look({ schoolId }: { schoolId: string }) {
  const look = readyOrMissing(await getSchoolLook({ schoolId }));
  return <LookForm key={schoolId} look={look} schoolId={schoolId} />;
}

export default async function SchoolLookPage() {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("School")}>
      <Suspense fallback={<LookFormSkeleton />}>
        <SchoolOnly can={canChangeRules} next="/settings/school">
          {({ school, areas }) => (
            <div className="flex flex-col gap-7">
              <Look schoolId={school.id} />
              <ListGroup className="empty:hidden">
                <SettingPageLink setting="tools" />
                {areas.roles === "change" && <TownRow schoolId={school.id} />}
              </ListGroup>
            </div>
          )}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
