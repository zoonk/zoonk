import { SchoolOnly } from "@/components/app/school-only";
import { SettingPageLink } from "@/components/settings/setting-pages";
import { SettingsPage } from "@/components/settings/settings-page";
import { StudentSignInForm } from "@/components/settings/student-sign-in-form";
import { canSetStudentLogins } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getSignInSettings } from "@zoonk/core/schools/roles/get-access";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Students") };
}

async function SignIn({ schoolId }: { schoolId: string }) {
  const [language, answer] = await Promise.all([getAppLocale(), getSignInSettings({ schoolId })]);
  const { grades, languages, picturesUpTo } = readyOrMissing(answer);

  return (
    <StudentSignInForm
      grades={grades.map(({ key, name }) => ({
        id: key,
        name: readName({ language, languages, name }),
      }))}
      key={schoolId}
      picturesUpTo={picturesUpTo}
      schoolId={schoolId}
    />
  );
}

export default async function StudentSettingsPage() {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("Students")}>
      <Suspense fallback={<Skeleton className="h-40 w-full rounded-lg" />}>
        <SchoolOnly can={({ settings }) => settings === "change"} next="/settings/students">
          {({ school, areas }) => (
            <div className="flex flex-col gap-7">
              {canSetStudentLogins(areas) && <SignIn schoolId={school.id} />}
              <ListGroup className="empty:hidden">
                {canSetStudentLogins(areas) && <SettingPageLink setting="talk" />}
                <SettingPageLink setting="notes" />
              </ListGroup>
            </div>
          )}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
