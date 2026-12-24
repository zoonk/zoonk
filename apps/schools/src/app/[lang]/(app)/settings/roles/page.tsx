import { SchoolOnly } from "@/components/app/school-only";
import { NewRole } from "@/components/roles/new-role";
import { RoleTable } from "@/components/roles/role-table";
import { SettingsPage } from "@/components/settings/settings-page";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getRoles } from "@zoonk/core/schools/roles/get-access";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Skeleton } from "@zoonk/ui/components/skeleton";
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

  const { canChange, roles } = readyOrMissing(answer);

  return (
    <div className="flex flex-col gap-6">
      {canChange && (
        <div className="flex">
          <NewRole schoolId={school.id} />
        </div>
      )}
      <RoleTable marks={words?.marks ?? ""} roles={roles} />
    </div>
  );
}

function RolesSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      {Array.from({ length: ROWS }, (_, index) => (
        <Skeleton className="h-11 w-full rounded-lg" key={index} />
      ))}
    </div>
  );
}

export default async function RolesPage() {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("Who sees what")} wide>
      <Suspense fallback={<RolesSkeleton />}>
        <SchoolOnly can={({ roles }) => roles !== undefined} next="/settings/roles">
          {({ school }) => <Roles school={school} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
