import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { getMyPlace } from "@/lib/my-company";
import { ShieldCheckIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "The page of trainings a law or the company asks everybody for.",
      message: "Required",
    }),
  };
}

async function Required({ params }: Pick<Props, "params">) {
  const [t] = await Promise.all([getExtracted(), getMyPlace({ params, place: "required" })]);
  return <EmptyPlace icon={ShieldCheckIcon} title={t("Nothing required yet")} />;
}

export default async function RequiredPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage
      title={t({
        description: "The page of trainings a law or the company asks everybody for.",
        message: "Required",
      })}
    >
      <Suspense fallback={null}>
        <Required params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
