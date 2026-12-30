import { SettingsPage } from "@/components/dashboard/settings/settings-page";
import { PageForm } from "@/components/dashboard/your-page/page-form";
import { readyOrMissing, toSearchText } from "@/lib/dashboard-answer";
import { getBrandPage } from "@zoonk/core/brands/pages/get-brand-page";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/settings/page">;

async function YourPage({ searchParams }: Pick<Props, "searchParams">) {
  const { language } = await searchParams;

  const { company, courses, languages, links, page, role, topics } = readyOrMissing(
    await getBrandPage({ language: toSearchText(language) }),
  );

  if (!page) {
    notFound();
  }

  return (
    <PageForm
      canManage={role !== "member"}
      company={company}
      courses={courses}
      key={page.language}
      languages={languages}
      links={links}
      page={page}
      title={company.name}
      topics={topics}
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
