import { DoorSkeleton } from "@/components/join/door-page";
import { Leaving } from "@/components/leaving/leaving";
import { getMyCompany } from "@/lib/my-company";
import { getLeaving } from "@/lib/my-learning";
import { missing } from "@/lib/ready-or-missing";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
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
  const [company, mine] = await Promise.all([getMyCompany(params), getMyCompanies()]);

  if (!company || !mine) {
    return missing();
  }

  const seen = await getLeaving(company.address);

  if (seen.status !== "ready" || !seen.data.leavesOn) {
    return missing();
  }

  // copied-on-purpose: each page reads whose certificates they are its own way, and draws the same.
  const certificates = await Promise.all(seen.data.codes.map((code) => readCertificate(code)));

  return (
    <Leaving
      email={mine.account.email}
      certificates={certificates.filter((certificate) => certificate !== null)}
      company={company}
      day={toIsoDay(seen.data.leavesOn)}
      hasPasskey={seen.data.hasPasskey}
    />
  );
}

export default function LeavingPage({ params }: Props) {
  return (
    <Suspense fallback={<DoorSkeleton />}>
      <Mine params={params} />
    </Suspense>
  );
}
