import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { getMyPlace } from "@/lib/my-company";
import { UsersIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/team">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "The page of the team somebody leads.", message: "My team" }) };
}

async function Team({ params }: Pick<Props, "params">) {
  const [t] = await Promise.all([getExtracted(), getMyPlace({ params, place: "team" })]);
  return <EmptyPlace icon={UsersIcon} title={t("Nobody in your team yet")} />;
}

export default async function TeamPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage
      title={t({ description: "The page of the team somebody leads.", message: "My team" })}
    >
      <Suspense fallback={null}>
        <Team params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
