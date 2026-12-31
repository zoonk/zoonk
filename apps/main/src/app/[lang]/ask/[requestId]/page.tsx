import { CompanyScreen } from "@/components/brands/company-screen";
import { getBrandProfile } from "@zoonk/core/brands/directory/get-brand-profile";
import { getBrandRequest } from "@zoonk/core/brands/problems/get-brand-request";
import { getSitePage } from "@zoonk/core/brands/sites/get-site";
import { RequestArriving, RequestClient } from "@zoonk/learner-web/company/request-client";
import { LearnerProvider } from "@zoonk/learner-web/components/learn/learner-provider";
import { TaskNotFound } from "@zoonk/learner-web/components/learn/task-not-found";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/ask/[requestId]">;

export const metadata: Metadata = { robots: { follow: false, index: false } };

/** The request's address is known only once the page is asked for, so its name waits in a hole of its own. */
function Arriving() {
  return (
    <Suspense>
      <RequestArriving />
    </Suspense>
  );
}

async function CompanyRequest({ params }: Pick<Props, "params">) {
  const [{ requestId }, language] = await Promise.all([params, getAppLocale()]);
  const result = await getBrandRequest({ requestId });

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  const { company } = result.request;
  const brand = await getBrandProfile({ brandSlug: company.slug, language });
  const page = brand && (await getSitePage({ language, organizationId: brand.id }));

  return (
    <CompanyScreen company={company}>
      <LearnerProvider>
        <RequestClient
          companySlug={company.slug}
          example={page?.example ?? ""}
          initialRequest={result.request}
          zoonkUrl=""
        />
      </LearnerProvider>
    </CompanyScreen>
  );
}

export default function CompanyRequestPage({ params }: Props) {
  return (
    <Suspense fallback={<Arriving />}>
      <CompanyRequest params={params} />
    </Suspense>
  );
}
