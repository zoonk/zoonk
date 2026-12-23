import { SignInGate } from "@/components/app/sign-in-gate";
import { ContractView, ContractViewSkeleton } from "@/components/settings/contract-view";
import { getZoonkUrl } from "@/components/site/site-links";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getSchoolContract } from "@zoonk/core/schools/plans/get-contract";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { MessageCircleIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Contract") };
}

async function Contract() {
  const [person, current] = await Promise.all([getSignedInPerson(), getCurrentSchool()]);

  if (!person) {
    return <SignInGate next="/settings/contract" />;
  }

  if (!current?.areas.money) {
    notFound();
  }

  const schoolId = current.school.id;

  return (
    <ContractView
      contract={readyOrMissing(await getSchoolContract({ schoolId }))}
      schoolId={schoolId}
    />
  );
}

export default async function ContractPage() {
  const [t, support] = await Promise.all([getExtracted(), getZoonkUrl("/support")]);

  return (
    <PlaceChildPage
      actions={
        <a className={buttonVariants({ size: "bar", variant: "outline" })} href={support}>
          <MessageCircleIcon aria-hidden="true" data-icon="inline-start" />
          {t({
            description: "Opens a conversation with the company behind the product.",
            message: "Talk to Zoonk",
          })}
        </a>
      }
      back={{ href: "/settings", label: t("Settings") }}
      measure="column"
      title={t({
        description: "The page with what a school agreed to pay Zoonk, and its invoices.",
        message: "Contract",
      })}
    >
      <Suspense fallback={<ContractViewSkeleton />}>
        <Contract />
      </Suspense>
    </PlaceChildPage>
  );
}
