import { SchoolOnly } from "@/components/app/school-only";
import { ContractView, ContractViewSkeleton } from "@/components/settings/contract-view";
import { SettingsPage } from "@/components/settings/settings-page";
import { canSeeContract } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSchoolBill } from "@zoonk/core/schools/billing/get-bill";
import { getSchoolContract } from "@zoonk/core/schools/plans/get-contract";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { MessageCircleIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "[billing] The plan a school pays for.", message: "Plan" }) };
}

async function Plan({ schoolId }: { schoolId: string }) {
  const [answer, bill] = await Promise.all([
    getSchoolContract({ schoolId }),
    getSchoolBill({ schoolId }),
  ]);

  return <ContractView bill={bill} contract={readyOrMissing(answer)} schoolId={schoolId} />;
}

export default async function ContractPage() {
  const t = await getExtracted();

  return (
    <SettingsPage
      renderAction={(size) => (
        <LearnLink className={buttonVariants({ size, variant: "outline" })} href="/help">
          <MessageCircleIcon aria-hidden="true" data-icon="inline-start" />
          {t({
            description: "Opens a conversation with the company behind the product.",
            message: "Talk to Zoonk",
          })}
        </LearnLink>
      )}
      title={t({ description: "[billing] The plan a school pays for.", message: "Plan" })}
    >
      <Suspense fallback={<ContractViewSkeleton />}>
        <SchoolOnly can={canSeeContract} next="/settings/contract">
          {({ school }) => <Plan schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
