import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { LoginScreen } from "../login-screen";

export default function ExpiredLoginPage({
  searchParams,
}: PageProps<"/auth/[locale]/login/expired">) {
  return (
    <>
      <PageStyles file="auth/[locale]/login/expired/page.tsx" />
      <LoginScreen expired searchParams={searchParams} />
    </>
  );
}
