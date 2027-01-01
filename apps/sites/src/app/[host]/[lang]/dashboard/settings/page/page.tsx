import { SettingsPage } from "@/components/dashboard/settings/settings-page";
import { PageForm } from "@/components/dashboard/your-page/page-form";
import { readyOrMissing, toSearchText } from "@/lib/dashboard-answer";
import { getTeamSite } from "@/lib/site";
import { getBrandPage } from "@zoonk/core/brands/pages/get-brand-page";
import { getSiteProfile } from "@zoonk/core/brands/sites/site-content";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/settings/page">;

async function YourPage({ searchParams }: Pick<Props, "searchParams">) {
  const { language } = await searchParams;

  const [site, { company, fonts, languages, links, page, role, website: lookedAt }] =
    await Promise.all([
      getTeamSite(),
      getBrandPage({ language: toSearchText(language) }).then(readyOrMissing),
    ]);

  if (!site || !page) {
    notFound();
  }

  const { organizationId, website } = site;
  const parts = await getSiteProfile({ language: page.language, organizationId });

  return (
    <PageForm
      canManage={role !== "member"}
      company={company}
      fonts={fonts}
      key={page.language}
      languages={languages}
      links={links}
      page={page}
      preview={{ ...parts, website }}
      website={lookedAt}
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
