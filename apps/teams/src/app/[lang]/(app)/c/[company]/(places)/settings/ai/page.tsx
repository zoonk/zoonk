import { CompanyChildPage } from "@/components/app/company-child-page";
import { AiCeiling } from "@/components/billing/ai-ceiling";
import { AiLines } from "@/components/billing/ai-lines";
import { MonthTotal } from "@/components/billing/month-total";
import { OwnAiSettings } from "@/components/own-ai/own-ai-settings";
import { getAi } from "@/lib/billing";
import { getMyPlace } from "@/lib/my-company";
import { getOwnAi } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/settings/ai">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Artificial intelligence") };
}

async function AiCost({ params }: Pick<Props, "params">) {
  const { company } = await params;

  const [{ role }, ai, ownAi] = await Promise.all([
    getMyPlace({ params, place: "settings" }),
    getAi(params),
    getOwnAi(company).then(readyOrMissing),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <MonthTotal cents={ai.aiCents} currency={ai.currency} startsAt={ai.monthStartsAt} />
      {ai.ceiling && <AiCeiling ceiling={ai.ceiling} />}
      <AiLines ai={ai} company={company} isOwner={role === "owns"} />
      <OwnAiSettings ai={ownAi} company={company} />
    </div>
  );
}

export default async function AiPage({ params }: Pick<Props, "params">) {
  const t = await getExtracted();

  return (
    <CompanyChildPage
      back={{ label: t("Settings"), path: "/settings" }}
      measure="column"
      params={params}
      pending={
        <div className="flex flex-col gap-8">
          <Skeleton className="h-14 w-40" />
          <Skeleton className="h-72 w-full" />
        </div>
      }
      title={t("Artificial intelligence")}
    >
      <AiCost params={params} />
    </CompanyChildPage>
  );
}
