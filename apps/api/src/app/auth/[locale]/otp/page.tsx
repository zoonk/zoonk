import { OTPScreen } from "./otp-screen";

export default function OTPPage({ searchParams }: PageProps<"/auth/[locale]/otp">) {
  return <OTPScreen searchParams={searchParams} />;
}
