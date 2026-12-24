import { AiCeiling } from "@/components/billing/ai-ceiling";
import { AiLines } from "@/components/billing/ai-lines";
import { MonthTotal } from "@/components/billing/month-total";
import { OwnAiSettings } from "@/components/own-ai/own-ai-settings";
import { getAi } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { getOwnAi } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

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

async function Back({ children, params }: { children: React.ReactNode } & Pick<Props, "params">) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/settings"), label: t("Settings") }}
      measure="column"
      title={t("Artificial intelligence")}
    >
      {children}
    </PlaceChildPage>
  );
}

export default function AiPage({ params }: Pick<Props, "params">) {
  return (
    <Suspense fallback={null}>
      <Back params={params}>
        <Suspense
          fallback={
            <div className="flex flex-col gap-8">
              <Skeleton className="h-14 w-40" />
              <Skeleton className="h-72 w-full" />
            </div>
          }
        >
          <AiCost params={params} />
        </Suspense>
      </Back>
    </Suspense>
  );
}
