import { SetupScreen } from "../setup-screen";

export { getSetupMetadata as generateMetadata } from "../setup-screen";

export default function SchoolSetupPage({
  searchParams,
}: PageProps<"/auth/[locale]/setup/school">) {
  return <SetupScreen isSchool searchParams={searchParams} />;
}
