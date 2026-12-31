import { OwnAiSettings } from "@/components/own-ai/own-ai-settings";
import { SettingsPage } from "@/components/settings/settings-page";
import { getOwnAi } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Title over what a company lets its own AI, such as Claude, do.",
    message: "Your own AI",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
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
      title={await getTitle()}
    />
  );
}
