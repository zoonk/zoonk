import { SchoolOnly } from "@/components/app/school-only";
import { SettingsPage } from "@/components/settings/settings-page";
import { StudentSignInForm } from "@/components/settings/student-sign-in-form";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/place-words";
import { getSignInSettings } from "@zoonk/core/schools/roles/get-access";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("How students sign in") };
}

async function SignIn({ schoolId }: { schoolId: string }) {
  const [language, answer] = await Promise.all([getAppLocale(), getSignInSettings({ schoolId })]);
  const { grades, helpers, languages, picturesUpTo, staff } = readyOrMissing(answer);

  return (
    <StudentSignInForm
      grades={grades.map(({ key, name }) => ({
        id: key,
        name: readName({ language, languages, name }),
      }))}
      helpers={helpers}
      key={schoolId}
      picturesUpTo={picturesUpTo}
      schoolId={schoolId}
      staff={staff}
    />
  );
}

export default async function StudentSettingsPage() {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("How students sign in")}>
      <Suspense fallback={<Skeleton className="h-40 w-full rounded-lg" />}>
        <SchoolOnly can={({ settings }) => settings === "change"} next="/settings/students">
          {({ school }) => <SignIn schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
