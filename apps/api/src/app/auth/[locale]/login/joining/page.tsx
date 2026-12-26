import { LoginScreen } from "../login-screen";

/** For whoever came by the link their company sent, who may think they need an email of its. */
export default function JoiningLoginPage({
  searchParams,
}: PageProps<"/auth/[locale]/login/joining">) {
  return <LoginScreen expired={false} isJoining searchParams={searchParams} />;
}
