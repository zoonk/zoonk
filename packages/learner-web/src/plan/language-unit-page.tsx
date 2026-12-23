import { getLanguageUnitView } from "@zoonk/core/view-models/language/get-language-unit-view";
import { getPlanTabPathView } from "@zoonk/core/view-models/plan/get-plan-view";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { AuthGatePage } from "../components/auth-gate";
import { DetailSkeleton } from "../components/learn/detail-skeleton";
import { LearnNotFound } from "../frame/learn-not-found";
import { type RouteProps } from "../i18n/route-props";
import { getTutorViewer } from "../lib/learn/tutor-viewer";
import { isCurrentUnit } from "./current-unit";
import { UnitScreenClient } from "./unit-screen-client";

type Props = RouteProps<"chapterId">;

export async function getLanguageUnitMetadata(): Promise<Metadata> {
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
    return <LearnNotFound />;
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

export function LanguageUnitPage(props: Props) {
  return (
    <Suspense fallback={<DetailSkeleton bottomBar />}>
      <UnitBody {...props} />
    </Suspense>
  );
}
