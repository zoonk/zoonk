import { AuthGatePage } from "@/components/auth-gate";
import { CertificateClaimArrival } from "@/components/learn/certificate-claim-arrival";
import { listCurrentUserCertificates } from "@zoonk/core/certificates/list-certificates";
import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { listCurrentUserGoalPaths } from "@zoonk/core/goals/list-current-user-goals";
import { MEASURED_CLASS, PAGE_COLUMN_CLASS, pageMeasureClass } from "@zoonk/learn/_components/page";
import {
  type CertificateUpNext,
  CertificatesBar,
  CertificatesHeader,
  CertificatesScreen,
} from "@zoonk/learn/certificates/certificates-screen";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { getCertificateLinks } from "@zoonk/utils/certificate-links";
import { getBaseUrl } from "@zoonk/utils/origin";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

const BACK_HREF = "/today";
const CERTIFIED_GOAL_KINDS = new Set(["exam", "language", "learn"]);

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Certificates") };
}

/** What each active goal still has to do for its certificate. */
function toUpNext(goals: GoalView[]): CertificateUpNext[] {
  return goals
    .filter((goal) => goal.status === "active" && CERTIFIED_GOAL_KINDS.has(goal.kind))
    .filter((goal) => goal.kind === "language" || goal.plan?.lessonsTotal)
    .map(
      ({ displayName, id, kind, languageFlag, examDate, plan, targetLanguage, targetRegion }) => ({
        endDate: examDate,
        goal: { displayName, languageFlag, targetLanguage, targetRegion },
        id,
        progress:
          kind === "language" || !plan?.lessonsTotal ? null : plan.lessonsDone / plan.lessonsTotal,
      }),
    );
}

async function CertificatesContent() {
  const [result, goals] = await Promise.all([
    listCurrentUserCertificates(),
    listCurrentUserGoalPaths(),
  ]);

  if (result.status !== "ready") {
    const t = await getExtracted();

    return (
      <>
        <CertificatesBar back={BACK_HREF} />
        <AuthGatePage
          description={t(
            "A certificate for every course level, language level and plan you finish.",
          )}
          next="/certificates"
          title={t("Certificates")}
        />
      </>
    );
  }

  const origin = getBaseUrl();

  return (
    <>
      <CertificateClaimArrival destination="/certificates" />
      <CertificatesScreen
        back={BACK_HREF}
        certificates={result.certificates.map((facts) => ({
          facts,
          links: facts.locked ? null : getCertificateLinks({ ...facts, origin }),
        }))}
        continueHref={BACK_HREF}
        upNext={result.certificates.length > 0 ? [] : toUpNext(goals?.goals ?? [])}
      />
    </>
  );
}

function CertificatesSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-8">
      <CertificatesBar back={BACK_HREF} />
      <div
        className={cn(
          PAGE_COLUMN_CLASS,
          MEASURED_CLASS,
          pageMeasureClass("list"),
          "flex flex-col gap-8",
        )}
      >
        <CertificatesHeader />
        <div className="grid gap-x-6 gap-y-7 lg:grid-cols-[repeat(auto-fill,minmax(18rem,1fr))]">
          {Array.from({ length: 3 }, (_, index) => (
            <div className="flex items-center gap-3 lg:flex-col lg:items-stretch" key={index}>
              <Skeleton className="aspect-297/210 w-18 shrink-0 rounded-sm lg:w-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-3.5 w-48 max-w-2/3 rounded-sm" />
                <Skeleton className="h-3 w-32 max-w-1/2 rounded-sm" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function CertificatesPage() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(learn)/certificates/page.tsx" />
      <Suspense fallback={<CertificatesSkeleton />}>
        <CertificatesContent />
      </Suspense>
    </>
  );
}
