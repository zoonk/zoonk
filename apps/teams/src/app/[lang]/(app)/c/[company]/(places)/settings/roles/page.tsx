import { RoleRows } from "@/components/settings/role-rows";
import { SettingsPage } from "@/components/settings/settings-page";
import { getWhoLearnsAlone } from "@/lib/my-library";
import { getRoles } from "@/lib/reads";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Who does what") };
}

export default async function RolesPage({
  params,
}: PageProps<"/[lang]/c/[company]/settings/roles">) {
  const t = await getExtracted();

  return (
    <SettingsPage
      params={params}
      render={async ({ address }) => {
        const [roles, { who }] = await Promise.all([
          getRoles(address),
          getWhoLearnsAlone(address).then(readyOrMissing),
        ]);

        return <RoleRows company={address} whoLearnsAlone={who} {...roles} />;
      }}
      title={t("Who does what")}
    />
  );
}
