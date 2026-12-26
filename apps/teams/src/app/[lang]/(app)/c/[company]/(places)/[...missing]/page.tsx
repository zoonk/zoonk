import { NothingHere } from "@/components/app/nothing-here";
import { getMyCompany } from "@/lib/my-company";
import { missing } from "@/lib/ready-or-missing";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/[...missing]">;

async function Missing({ params }: Pick<Props, "params">) {
  const [t, company] = await Promise.all([getExtracted(), getMyCompany(params)]);
  return company ? <NothingHere inFrame title={t("Page not found")} /> : missing();
}

/** An address no page has. The proxy, which names the language for `global-not-found.tsx`, skips a company's pages. */
export default function MissingPage({ params }: Props) {
  return (
    <Suspense>
      <Missing params={params} />
    </Suspense>
  );
}
