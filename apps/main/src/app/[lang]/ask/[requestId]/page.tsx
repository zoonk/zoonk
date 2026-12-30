import { CompanyScreen } from "@/components/brands/company-screen";
import { getBrandRequest } from "@zoonk/core/brands/problems/get-brand-request";
import { RequestArriving, RequestClient } from "@zoonk/learner-web/company/request-client";
import { LearnerProvider } from "@zoonk/learner-web/components/learn/learner-provider";
import { TaskNotFound } from "@zoonk/learner-web/components/learn/task-not-found";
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
  const { requestId } = await params;
  const result = await getBrandRequest({ requestId });

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  const { company } = result.request;

  return (
    <CompanyScreen company={company}>
      <LearnerProvider>
        <RequestClient
          companySlug={company.slug}
          example=""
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
