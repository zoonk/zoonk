import { getCompanySite, readSitePage } from "@/lib/site";
import { getBrandRequest } from "@zoonk/core/brands/problems/get-brand-request";
import { RequestArriving, RequestClient } from "@zoonk/learner-web/company/request-client";
import { TaskNotFound } from "@zoonk/learner-web/components/learn/task-not-found";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getMainPageUrl } from "@zoonk/utils/url";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/ask/[requestId]">;

export const metadata: Metadata = { robots: { follow: false, index: false } };

/** What someone brought to the company, at its own address, so a refresh or Back finds it as it stands. */
async function Request({ params }: Pick<Props, "params">) {
  const [{ requestId }, site, locale] = await Promise.all([
    params,
    getCompanySite(),
    getAppLocale(),
  ]);

  const [result, { page }] = await Promise.all([
    getBrandRequest({ requestId }),
    readSitePage(site),
  ]);

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  return (
    <RequestClient
      companySlug={site.slug}
      example={page?.example ? `${page.example}…` : ""}
      initialRequest={result.request}
      zoonkUrl={getMainPageUrl({ locale, path: "" })}
    />
  );
}

export default function RequestPage({ params }: Props) {
  return (
    <Suspense fallback={<RequestArriving />}>
      <Request params={params} />
    </Suspense>
  );
}
