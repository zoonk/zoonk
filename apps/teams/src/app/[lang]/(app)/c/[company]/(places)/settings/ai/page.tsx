import { AiCeiling } from "@/components/billing/ai-ceiling";
import { AiLines } from "@/components/billing/ai-lines";
import { MonthTotal } from "@/components/billing/month-total";
import { SettingsPage } from "@/components/settings/settings-page";
import { getAi } from "@/lib/billing";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description:
      "Setting: practice calls and chats and our help in a lesson, each on or off, and what they cost.",
    message: "Practice and AI",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

export default async function AiPage({ params }: PageProps<"/[lang]/c/[company]/settings/ai">) {
  return (
    <SettingsPage
      params={params}
      pending={
        <>
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-44 w-full" />
        </>
      }
      render={async ({ address, role }) => {
        const ai = await getAi(params);

        return (
          <>
            <MonthTotal cents={ai.aiCents} currency={ai.currency} startsOn={ai.monthStartsOn} />
            {ai.ceiling && <AiCeiling ceiling={ai.ceiling} />}
            <AiLines ai={ai} company={address} isOwner={role === "owns"} />
          </>
        );
      }}
      title={await getTitle()}
    />
  );
}
