import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { RecordRows, RequiredList } from "@/components/required/required-list";
import { getMyPlace } from "@/lib/my-company";
import { getRequiredPath } from "@/lib/required-paths";
import { getLawList, getRequired, getSentCertificates } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon, ShieldCheckIcon } from "lucide-react";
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

  const [required, { laws }, sent] = await Promise.all([
    getRequired(address),
    getLawList(address),
    getSentCertificates(address),
  ]);

  if (required.trainings.length > 0) {
    return <RequiredList company={address} laws={laws} sent={sent.length} {...required} />;
  }

  return (
    <>
      <EmptyPlace
        description={t({
          description:
            "On the page of required trainings, before a company has any. Where it is and what it does decide which laws reach it.",
          message: "Where you are and what you do decide the list.",
        })}
        icon={ShieldCheckIcon}
        title={t("Nothing required yet")}
      >
        <LearnLink
          className={buttonVariants({ size: "lg" })}
          href={getRequiredPath(address, "/check")}
        >
          {t({
            description: "[button] Opens the list of trainings laws ask of this company.",
            message: "See what the law asks",
          })}
        </LearnLink>
      </EmptyPlace>
      <RecordRows company={address} sent={sent.length} />
    </>
  );
}

async function Add({ params }: Pick<Props, "params">) {
  const [t, { address }] = await Promise.all([
    getExtracted(),
    getMyPlace({ params, place: "required" }),
  ]);

  return (
    <LearnLink
      className={buttonVariants({ variant: "outline" })}
      href={getRequiredPath(address, "/library")}
    >
      <PlusIcon aria-hidden="true" data-icon="inline-start" />
      {t({
        description: "[button] Opens the mandatory courses a company can add to its list.",
        message: "Add",
      })}
    </LearnLink>
  );
}

export default async function RequiredPage({ params }: Props) {
  return (
    <CompanyRootPage
      action={
        <Suspense fallback={null}>
          <Add params={params} />
        </Suspense>
      }
      className="gap-10"
      title={await getRequiredTitle()}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Required params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
