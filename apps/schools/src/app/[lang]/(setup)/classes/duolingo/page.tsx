import { SignInGate } from "@/components/app/sign-in-gate";
import { AddedLanguages } from "@/components/language/added-languages";
import { AskToBring, BringLanguages } from "@/components/language/bring-languages";
import { CheckLanguages } from "@/components/language/check-languages";
import { languageOptions } from "@/components/language/language-options";
import { StepPage } from "@/components/setup/step-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getImport, getWhoBrings } from "@zoonk/core/schools/imports/get-import";
import { getFirstDay } from "@zoonk/core/schools/schools/get-school-start";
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

  const { areas, school } = current;

  if (areas.people !== "change") {
    const names = await getWhoBrings({ schoolId: school.id });
    return <AskToBring names={readyOrMissing(names)} school={school} />;
  }

  if (!list) {
    return <BringLanguages school={school} />;
  }

  const importId = isUuid(list) ? list : notFound();
  const seen = readyOrMissing(await getImport({ importId, schoolId: school.id }));

  if (!seen?.duolingo) {
    return notFound();
  }

  if (seen.state === "saved") {
    const facts = school.kind === "solo" ? await getFirstDay({ schoolId: school.id }) : null;

    return (
      <AddedLanguages
        about={{ importId, schoolId: school.id }}
        asksLogins={facts?.status === "ready" && facts.data.studentLogins === "ask"}
        school={school}
        seen={seen}
      />
    );
  }

  return (
    <CheckLanguages
      duolingo={seen.duolingo}
      importId={importId}
      key={importId}
      languages={await languageOptions()}
      school={school}
      seen={seen}
    />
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
