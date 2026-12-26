import { RoleRows } from "@/components/settings/role-rows";
import { SettingsPage } from "@/components/settings/settings-page";
import { getRoles } from "@/lib/reads";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/settings/roles">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Who does what") };
}

export default async function RolesPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <SettingsPage
      params={params}
      render={async ({ address }) => <RoleRows company={address} roles={await getRoles(address)} />}
      title={t("Who does what")}
    />
  );
}
