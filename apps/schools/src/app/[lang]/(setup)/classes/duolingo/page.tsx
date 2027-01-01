import { SignInGate } from "@/components/app/sign-in-gate";
import { BringLanguages } from "@/components/language/bring-languages";
import { CheckLanguages } from "@/components/language/check-languages";
import { languageOptions } from "@/components/language/language-options";
import { StepPage } from "@/components/setup/step-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getImport } from "@zoonk/core/schools/imports/get-import";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/duolingo">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Classes from Duolingo") };
}

async function MoveClasses({ searchParams }: Pick<Props, "searchParams">) {
  const [current, { list }] = await Promise.all([getCurrentSchool(), searchParams]);

  if (!current) {
    return <SignInGate next="/classes/duolingo" />;
  }

  const { school } = current;
  const importId = typeof list === "string" && isUuid(list) ? list : null;
  const seen = importId ? readyOrMissing(await getImport({ importId, schoolId: school.id })) : null;

  if (list && !seen?.duolingo) {
    notFound();
  }

  return importId && seen ? (
    <CheckLanguages
      key={importId}
      languages={await languageOptions()}
      school={school}
      importId={importId}
      seen={seen}
    />
  ) : (
    <BringLanguages school={school} />
  );
}

export default async function DuolingoPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <StepPage title={t("Bring your classes from Duolingo")}>
          <ListSkeleton rows={2} />
        </StepPage>
      }
    >
      <MoveClasses searchParams={searchParams} />
    </Suspense>
  );
}
