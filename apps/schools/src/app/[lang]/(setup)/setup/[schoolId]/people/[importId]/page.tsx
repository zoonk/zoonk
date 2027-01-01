import { PeopleFound } from "@/components/setup/people-found";
import { StepPage } from "@/components/setup/step-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSetupPath } from "@/lib/setup-paths";
import { getSetupSchool } from "@/lib/setup-school";
import { getImport } from "@zoonk/core/schools/imports/get-import";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/setup/[schoolId]/people/[importId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("We read your list") };
}

async function Found({ params }: Pick<Props, "params">) {
  const { importId, schoolId } = await params;

  if (!isUuid(importId)) {
    notFound();
  }

  const [{ school, start }, answer, locale] = await Promise.all([
    getSetupSchool(schoolId),
    getImport({ importId, schoolId }),
    getAppLocale(),
  ]);

  const seen = readyOrMissing(answer);

  if (seen?.state !== "asking") {
    return redirect({
      href: seen?.state === "saved" ? "/today" : getSetupPath(schoolId, "people"),
      locale,
    });
  }

  // Duolingo's reports say what each class learns, which their own page asks about.
  if (seen.duolingo) {
    return redirect({ href: `/classes/duolingo?list=${importId}`, locale });
  }

  return (
    <PeopleFound
      alone={start.kind === "solo"}
      importId={importId}
      languages={start.languages}
      school={school}
      schoolId={schoolId}
      seen={seen}
    />
  );
}

export default async function PeopleFoundPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <StepPage title={t("We read your list")}>
          <ListSkeleton />
        </StepPage>
      }
    >
      <Found params={params} />
    </Suspense>
  );
}
