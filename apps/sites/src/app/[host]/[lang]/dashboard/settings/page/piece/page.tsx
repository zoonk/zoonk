import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { RowsSkeleton } from "@/components/dashboard/rows-skeleton";
import { PieceForm } from "@/components/dashboard/your-page/piece-form";
import { readyOrMissing, toSearchText } from "@/lib/dashboard-answer";
import { buildExplorerActivity } from "@zoonk/core/brands/pages/explorer-activity";
import { getBrandPage } from "@zoonk/core/brands/pages/get-brand-page";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/settings/page/piece">;

async function Piece({ searchParams }: Pick<Props, "searchParams">) {
  const { language } = await searchParams;

  const { page, subscribed } = readyOrMissing(
    await getBrandPage({ language: toSearchText(language) }),
  );

  if (!page?.explorer || !subscribed) {
    notFound();
  }

  const drawn = buildExplorerActivity(page.explorer);

  return (
    <PieceForm
      drawn={drawn.ok ? drawn : { mistake: drawn.mistake, ok: drawn.ok }}
      key={page.language}
      language={page.language}
      piece={page.explorer}
    />
  );
}

export default async function PieceSettings({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/settings/page", label: t("Your page") }}
      title={t("Something to play with")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Piece searchParams={searchParams} />
      </Suspense>
    </DashboardChildPage>
  );
}
