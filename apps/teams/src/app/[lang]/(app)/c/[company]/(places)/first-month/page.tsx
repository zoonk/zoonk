import { CompanyChildPage } from "@/components/app/company-child-page";
import { MyMonth } from "@/components/path/my-month";
import { getMyMonth } from "@/lib/my-paths";
import { missing } from "@/lib/ready-or-missing";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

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
    return missing();
  }

  return <MyMonth {...mine.data} />;
}

export default async function MyMonthPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyChildPage
      back={{
        label: t({ description: "[app-home] The first page of a company's app.", message: "Home" }),
        path: "",
      }}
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
