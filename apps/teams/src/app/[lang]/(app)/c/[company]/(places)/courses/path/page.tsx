import { CompanyChildPage } from "@/components/app/company-child-page";
import { Paths } from "@/components/path/paths";
import { getPaths } from "@/lib/my-paths";
import { missing } from "@/lib/ready-or-missing";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/courses/path">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "The page of what each new person at a company gets in their first month.",
      message: "New hires",
    }),
  };
}

async function MyPaths({ params }: Pick<Props, "params">) {
  const { company } = await params;
  const found = await getPaths(company);

  if (found.status !== "ready") {
    return missing();
  }

  return <Paths company={company} paths={found.data} />;
}

export default async function FirstMonthsPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyChildPage
      back={{ label: t("Courses"), path: "/courses" }}
      params={params}
      title={t({
        description: "The page of what each new person at a company gets in their first month.",
        message: "New hires",
      })}
    >
      <MyPaths params={params} />
    </CompanyChildPage>
  );
}
