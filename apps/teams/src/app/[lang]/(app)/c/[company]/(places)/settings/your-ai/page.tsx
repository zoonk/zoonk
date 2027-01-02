import { OwnAiSettings } from "@/components/own-ai/own-ai-settings";
import { getOwnAiTitle } from "@/components/own-ai/own-ai-title";
import { SettingsPage } from "@/components/settings/settings-page";
import { getOwnAi } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { type Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getOwnAiTitle() };
}

export default async function OwnAiPage({
  params,
}: PageProps<"/[lang]/c/[company]/settings/your-ai">) {
  return (
    <SettingsPage
      params={params}
      render={async ({ address }) => (
        <OwnAiSettings ai={readyOrMissing(await getOwnAi(address))} company={address} />
      )}
      title={await getOwnAiTitle()}
    />
  );
}
