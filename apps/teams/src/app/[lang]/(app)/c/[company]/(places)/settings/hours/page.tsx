import { Hours } from "@/components/hours/hours";
import { SettingsPage } from "@/components/settings/settings-page";
import { getWorkingHours } from "@/lib/lead-reads";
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

export default async function HoursPage({ params }: Props) {
  return (
    <SettingsPage
      params={params}
      render={async ({ address }) => {
        const seen = await getWorkingHours(address);

        return seen.status === "ready" ? (
          <Hours company={address} groups={seen.data.groups} hours={seen.data.company} />
        ) : (
          missing()
        );
      }}
      title={await getTitle()}
    />
  );
}
