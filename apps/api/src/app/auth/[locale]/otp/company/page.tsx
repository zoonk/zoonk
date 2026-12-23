import { Suspense } from "react";
import { getCompanyFrame } from "../../../_utils/company-frame";
import { OTPScreen } from "../otp-screen";

type Props = PageProps<"/auth/[locale]/otp/company">;

async function CompanyOTP({ searchParams }: Pick<Props, "searchParams">) {
  return <OTPScreen frame={await getCompanyFrame(searchParams)} searchParams={searchParams} />;
}

export default function CompanyOTPPage({ searchParams }: Props) {
  return (
    <Suspense>
      <CompanyOTP searchParams={searchParams} />
    </Suspense>
  );
}
