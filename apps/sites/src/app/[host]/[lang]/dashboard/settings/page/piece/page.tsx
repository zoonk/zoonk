import { PieceForm } from "@/components/dashboard/your-page/piece-form";
import { drawBrandPiece } from "@zoonk/core/brands/pages/draw-brand-piece";
import { getBrandPage } from "@zoonk/core/brands/pages/get-brand-page";
import { DashboardChildPage } from "@zoonk/dashboard/page/child-page";
import { readyOrMissing, toSearchText } from "@zoonk/dashboard/page/dashboard-answer";
import { RowsSkeleton } from "@zoonk/dashboard/page/rows-skeleton";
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

  const drawn = readyOrMissing(await drawBrandPiece({ piece: page.explorer }));

  return (
    <PieceForm drawn={drawn} key={page.language} language={page.language} piece={page.explorer} />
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
