import { Suspense } from "react";
import { getCompanyFrame } from "../../../_utils/company-frame";
import { SetupScreen } from "../setup-screen";

export { getSetupMetadata as generateMetadata } from "../setup-screen";

type Props = PageProps<"/auth/[locale]/setup/company">;

async function CompanySetup({ searchParams }: Pick<Props, "searchParams">) {
  return <SetupScreen frame={await getCompanyFrame(searchParams)} searchParams={searchParams} />;
}

export default function CompanySetupPage({ searchParams }: Props) {
  return (
    <Suspense>
      <CompanySetup searchParams={searchParams} />
    </Suspense>
  );
}
