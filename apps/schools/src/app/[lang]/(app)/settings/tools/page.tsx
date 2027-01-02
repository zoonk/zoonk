import { SchoolOnly } from "@/components/app/school-only";
import { SettingsPage } from "@/components/settings/settings-page";
import { ToolSwitches } from "@/components/settings/tool-switches";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { canChangeRules } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getSchoolTools } from "@zoonk/core/schools/settings/get-settings";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "A school's settings: which parts of the app it uses.",
      message: "What your school uses",
    }),
  };
}

async function Tools({ schoolId }: { schoolId: string }) {
  const language = await getAppLocale();

  const [answer, words] = await Promise.all([
    getSchoolTools({ schoolId }),
    getSchoolWords({ language, schoolId }),
  ]);

  const { tools } = readyOrMissing(answer);

  if (tools.length === 0) {
    notFound();
  }

  return (
    words && <ToolSwitches key={schoolId} marks={words.marks} schoolId={schoolId} tools={tools} />
  );
}

export default async function ToolsPage() {
  const t = await getExtracted();

  return (
    <SettingsPage
      back={{ href: "/settings/school", label: t("School") }}
      title={t({
        description: "A school's settings: which parts of the app it uses.",
        message: "What your school uses",
      })}
    >
      <Suspense
        fallback={
          <ListSkeleton
            rows={3}
            trailing={<Skeleton className="h-5 w-9 shrink-0 rounded-full" />}
          />
        }
      >
        <SchoolOnly can={canChangeRules} next="/settings/tools">
          {({ school }) => <Tools schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
