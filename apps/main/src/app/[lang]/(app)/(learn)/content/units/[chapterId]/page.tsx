import { AuthGatePage } from "@/components/auth-gate";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { DetailSkeleton } from "@/components/learn/detail-skeleton";
import { getTutorViewer } from "@/lib/learn/tutor-viewer";
import { getLanguageUnitView } from "@zoonk/core/view-models/language/get-language-unit-view";
import { getPlanTabPathView } from "@zoonk/core/view-models/plan/get-plan-view";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { LearnNotFound } from "../../../_components/learn-not-found";
import { isCurrentUnit } from "./current-unit";
import { UnitScreenClient } from "./unit-screen-client";

type Props = PageProps<"/[lang]/content/units/[chapterId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Unit") };
}

async function UnitBody({ params }: Props) {
  const { chapterId } = await params;

  const [result, tutor, plan] = await Promise.all([
    getLanguageUnitView({ chapterId }),
    getTutorViewer(),
    getPlanTabPathView(),
  ]);

  if (result.status === "unauthorized") {
    const t = await getExtracted();

    return (
      <AuthGatePage
        description={t("A unit of your language plan, with its lessons and how far you are.")}
        next={`/content/units/${chapterId}`}
        title={t("Unit")}
      />
    );
  }

  if (result.status !== "ready") {
    return (
      <NotFoundPage>
        <LearnNotFound />
      </NotFoundPage>
    );
  }

  return (
    <DrawnMath content={result.unit}>
      <UnitScreenClient
        tutor={tutor}
        unit={result.unit}
        upNext={isCurrentUnit({ chapterId, plan })}
      />
    </DrawnMath>
  );
}

export default function LanguageUnitPage(props: Props) {
  return (
    <>
      <PageStyles file="[lang]/(app)/(learn)/content/units/[chapterId]/page.tsx" />
      <Suspense fallback={<DetailSkeleton bottomBar />}>
        <UnitBody {...props} />
      </Suspense>
    </>
  );
}
