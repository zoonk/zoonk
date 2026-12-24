import { SchoolOnly } from "@/components/app/school-only";
import { ContractView, ContractViewSkeleton } from "@/components/settings/contract-view";
import { SettingsPage } from "@/components/settings/settings-page";
import { getZoonkUrl } from "@/components/site/site-links";
import { canSeeContract } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSchoolContract } from "@zoonk/core/schools/plans/get-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { MessageCircleIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Contract") };
}

async function Contract({ schoolId }: { schoolId: string }) {
  const answer = await getSchoolContract({ schoolId });
  return <ContractView contract={readyOrMissing(answer)} schoolId={schoolId} />;
}

export default async function ContractPage() {
  const [t, support] = await Promise.all([getExtracted(), getZoonkUrl("/support")]);

  return (
    <SettingsPage
      actions={
        <a className={buttonVariants({ size: "bar", variant: "outline" })} href={support}>
          <MessageCircleIcon aria-hidden="true" data-icon="inline-start" />
          {t({
            description: "Opens a conversation with the company behind the product.",
            message: "Talk to Zoonk",
          })}
        </a>
      }
      title={t({
        description: "The page with what a school agreed to pay Zoonk, and its invoices.",
        message: "Contract",
      })}
    >
      <Suspense fallback={<ContractViewSkeleton />}>
        <SchoolOnly can={canSeeContract} next="/settings/contract">
          {({ school }) => <Contract schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
