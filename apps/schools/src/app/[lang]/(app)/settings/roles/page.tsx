import { SchoolOnly } from "@/components/app/school-only";
import { NewRole } from "@/components/roles/new-role";
import { RoleTable } from "@/components/roles/role-table";
import { SettingsPage } from "@/components/settings/settings-page";
import { TableSkeleton } from "@/components/settings/table-skeleton";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getRoles } from "@zoonk/core/schools/roles/get-access";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

const ROWS = 6;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Who sees what") };
}

async function Roles({ school }: { school: MySchool }) {
  const language = await getAppLocale();

  const [words, answer] = await Promise.all([
    getSchoolWords({ language, schoolId: school.id }),
    getRoles({ schoolId: school.id }),
  ]);

  return <RoleTable marks={words?.marks ?? ""} roles={readyOrMissing(answer).roles} />;
}

async function NewRoleAction({ size }: { size: "bar" | "sm" }) {
  const current = await getCurrentSchool();
  return current?.areas.roles === "change" && <NewRole size={size} schoolId={current.school.id} />;
}

export default async function RolesPage() {
  const t = await getExtracted();

  return (
    <SettingsPage
      renderAction={(size) => (
        <Suspense fallback={null}>
          <NewRoleAction size={size} />
        </Suspense>
      )}
      title={t("Who sees what")}
      wide
    >
      <Suspense fallback={<TableSkeleton rows={ROWS} />}>
        <SchoolOnly can={({ roles }) => roles !== undefined} next="/settings/roles">
          {({ school }) => <Roles school={school} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
