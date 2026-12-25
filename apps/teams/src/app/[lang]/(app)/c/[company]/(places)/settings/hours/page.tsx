import { CompanyChildPage } from "@/components/app/company-child-page";
import { Hours } from "@/components/hours/hours";
import { getWorkingHours } from "@/lib/lead-reads";
import { getMyPlace } from "@/lib/my-company";
import { missing } from "@/lib/ready-or-missing";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/settings/hours">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "The page of the hours a company's messages may arrive in.",
    message: "Reminders",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function HoursOfCompany({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "settings" });
  const seen = await getWorkingHours(address);

  if (seen.status !== "ready") {
    return missing();
  }

  const { company: hours, groups } = seen.data;
  return <Hours company={address} groups={groups} hours={hours} />;
}

// copied-on-purpose: Next reads a page's title and first look from its own file.
export default async function HoursPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyChildPage
      back={{ label: t("Settings"), path: "/settings" }}
      measure="column"
      params={params}
      title={await getTitle()}
    >
      <HoursOfCompany params={params} />
    </CompanyChildPage>
  );
}
