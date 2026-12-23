import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { getMyPlace } from "@/lib/my-company";
import { UsersIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("People") };
}

async function People({ params }: Pick<Props, "params">) {
  const [t] = await Promise.all([getExtracted(), getMyPlace({ params, place: "people" })]);
  return <EmptyPlace icon={UsersIcon} title={t("Nobody here yet")} />;
}

export default async function PeoplePage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage title={t("People")}>
      <Suspense fallback={null}>
        <People params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
