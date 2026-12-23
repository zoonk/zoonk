import { SetupScreen } from "./setup-screen";

export { getSetupMetadata as generateMetadata } from "./setup-screen";

export default function SetupPage({ searchParams }: PageProps<"/auth/[locale]/setup">) {
  return <SetupScreen searchParams={searchParams} />;
}
