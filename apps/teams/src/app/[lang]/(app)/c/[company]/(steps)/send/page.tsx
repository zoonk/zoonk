import { getCompanyPath } from "@/lib/company-paths";
import { getGivePath } from "@/lib/give-paths";
import { PAID_PARAM } from "@zoonk/core/teams/money/billing-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/send">;

function toPath({ paid, situation, training }: Awaited<Props["searchParams"]>): string {
  const situationId = uuidSchema().safeParse(situation).data;
  const trainingId = uuidSchema().safeParse(training).data;

  const path =
    (trainingId && getGivePath({ kind: "training", trainingId })) ||
    (situationId && getGivePath({ kind: "situation", situationId }));

  // Somebody may be paying on the address they left from.
  return path ? `${path}${paid ? `&${PAID_PARAM}=1` : ""}` : "";
}

async function Go({ params, searchParams }: Props): Promise<React.ReactNode> {
  const [{ company }, query, locale] = await Promise.all([params, searchParams, getAppLocale()]);
  return permanentRedirect({ href: getCompanyPath(company, toPath(query)), locale });
}

/** Who gets something is asked on its own page, so an address from before leads there. */
export default function SendPage(props: Props) {
  return (
    <Suspense>
      <Go {...props} />
    </Suspense>
  );
}
