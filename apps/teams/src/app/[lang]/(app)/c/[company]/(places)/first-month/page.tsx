import { CompanyChildPage } from "@/components/app/company-child-page";
import { MyMonth } from "@/components/path/my-month";
import { getMyMonth } from "@/lib/my-paths";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/c/[company]/first-month">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description:
        "Row on a new person's Today page. Opens everything in their first month at a company.",
      message: "Your first month",
    }),
  };
}

async function Month({ params }: Pick<Props, "params">) {
  const { company } = await params;
  const mine = await getMyMonth(company);

  if (mine.status !== "ready" || mine.data.items.length === 0) {
    notFound();
  }

  return <MyMonth {...mine.data} />;
}

export default async function MyMonthPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyChildPage
      back={{ label: t("Today"), path: "" }}
      params={params}
      title={t({
        description:
          "Row on a new person's Today page. Opens everything in their first month at a company.",
        message: "Your first month",
      })}
    >
      <Month params={params} />
    </CompanyChildPage>
  );
}
