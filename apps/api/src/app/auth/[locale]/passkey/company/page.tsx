import { Suspense } from "react";
import { getCompanyFrame } from "../../../_utils/company-frame";
import { PasskeyScreen } from "../passkey-screen";

type Props = PageProps<"/auth/[locale]/passkey/company">;

async function CompanyPasskey({ searchParams }: Pick<Props, "searchParams">) {
  return <PasskeyScreen frame={await getCompanyFrame(searchParams)} searchParams={searchParams} />;
}

export default function CompanyPasskeyPage({ searchParams }: Props) {
  return (
    <Suspense>
      <CompanyPasskey searchParams={searchParams} />
    </Suspense>
  );
}
