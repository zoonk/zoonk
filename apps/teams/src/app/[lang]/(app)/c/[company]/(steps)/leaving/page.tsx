import { Leaving } from "@/components/leaving/leaving";
import { StepSkeleton } from "@/components/steps/step-page";
import { getMyCompany } from "@/lib/my-company";
import { getLeaving } from "@/lib/my-learning";
import { missing } from "@/lib/ready-or-missing";
import { readCertificate } from "@zoonk/core/teams/proof/read-certificate";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/leaving">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("What’s yours") };
}

async function Mine({ params }: Pick<Props, "params">) {
  const company = await getMyCompany(params);

  if (!company) {
    return missing();
  }

  const seen = await getLeaving(company.address);

  if (seen.status !== "ready" || !seen.data.leavesOn) {
    return missing();
  }

  const certificates = await Promise.all(
    seen.data.certificates.map(async ({ code, opensUntil }) => {
      const certificate = await readCertificate(code);
      return certificate && opensUntil && { ...certificate, opensUntil: toIsoDay(opensUntil) };
    }),
  );

  return (
    <Leaving
      certificates={certificates.filter((certificate) => certificate !== null)}
      company={company}
      day={toIsoDay(seen.data.leavesOn)}
    />
  );
}

export default function LeavingPage({ params }: Props) {
  return (
    <Suspense fallback={<StepSkeleton />}>
      <Mine params={params} />
    </Suspense>
  );
}
