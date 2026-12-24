import { PagePreview } from "@/components/dashboard/page-preview";
import { SettingsPage } from "@/components/dashboard/settings/settings-page";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { PageForm } from "@/components/dashboard/your-page/page-form";
import { readyOrMissing, toSearchText } from "@/lib/dashboard-answer";
import { getBrandPage } from "@zoonk/core/brands/pages/get-brand-page";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/settings/page">;

async function YourPage({ searchParams }: Pick<Props, "searchParams">) {
  const { language } = await searchParams;

  const { company, languages, page, role, subscribed } = readyOrMissing(
    await getBrandPage({ language: toSearchText(language) }),
  );

  if (!page) {
    notFound();
  }

  if (!subscribed) {
    return (
      <>
        <div className="bg-muted rounded-2xl p-4 sm:p-8">
          <PagePreview {...company} {...page} />
        </div>
        <SubscribeInvite isMain isOwner={role === "owner"} reason="edit" />
      </>
    );
  }

  return (
    <PageForm
      canManage={role !== "member"}
      company={company}
      key={page.language}
      languages={languages}
      page={page}
    />
  );
}

export default async function YourPageSettings({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("Your page")} wide>
      <Suspense fallback={<RowsSkeleton />}>
        <YourPage searchParams={searchParams} />
      </Suspense>
    </SettingsPage>
  );
}
