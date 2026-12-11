import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { LoginScreen } from "./login-screen";

export default function LoginPage({ searchParams }: PageProps<"/auth/[locale]/login">) {
  return (
    <>
      <PageStyles file="auth/[locale]/login/page.tsx" />
      <LoginScreen expired={false} searchParams={searchParams} />
    </>
  );
}
