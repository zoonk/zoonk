import { CompanyRootPage } from "@/components/app/company-page";
import { LooseTrainings } from "@/components/required/loose-trainings";
import { ReadyToGive, RecordRows, RequiredList } from "@/components/required/required-list";
import { getMyPlace } from "@/lib/my-company";
import { getRequiredPath } from "@/lib/required-paths";
import { getLawList, getRequired, getSentCertificates } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getRequiredTitle() };
}

async function Required({ params }: Pick<Props, "params">) {
  const [t, { address }] = await Promise.all([
    getExtracted(),
    getMyPlace({ params, place: "required" }),
  ]);

  const [{ given: _given, ...required }, { laws }, sent] = await Promise.all([
    getRequired(address),
    getLawList(address),
    getSentCertificates(address),
  ]);

  if (required.trainings.length > 0) {
    return <RequiredList company={address} laws={laws} sent={sent.length} {...required} />;
  }

  return (
    <>
      <LearnLink
        className={buttonVariants({ className: "self-start", size: "lg" })}
        href={getRequiredPath(address, "/check")}
      >
        {t({
          description: "A button. Opens the list of trainings laws ask of this company.",
          message: "See what the law asks",
        })}
      </LearnLink>
      <LooseTrainings company={address} loose={required.loose} today={required.today} />
      <ReadyToGive company={address} laws={laws} />
      <RecordRows company={address} sent={sent.length} />
    </>
  );
}

/** With the list and never before it: whichever came first would hold back the other. */
async function Add({ params }: Pick<Props, "params">) {
  const [t, { address }] = await Promise.all([
    getExtracted(),
    getMyPlace({ params, place: "required" }),
  ]);

  await Promise.all([getRequired(address), getLawList(address), getSentCertificates(address)]);

  return (
    <LearnLink
      className={buttonVariants({ size: "sm", variant: "outline" })}
      href={getRequiredPath(address, "/library")}
    >
      <PlusIcon aria-hidden="true" data-icon="inline-start" />
      {t({
        description: "A button. Opens the mandatory courses a company can add to its list.",
        message: "Add",
      })}
    </LearnLink>
  );
}

export default async function RequiredPage({ params }: Props) {
  const title = await getRequiredTitle();

  return (
    <Suspense
      fallback={
        <CompanyRootPage title={title}>
          <RowsSkeleton />
        </CompanyRootPage>
      }
    >
      <CompanyRootPage action={<Add params={params} />} title={title}>
        <Required params={params} />
      </CompanyRootPage>
    </Suspense>
  );
}
