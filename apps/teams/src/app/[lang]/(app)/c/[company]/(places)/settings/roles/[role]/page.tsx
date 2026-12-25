import { FreshVisit } from "@/components/app/fresh-visit";
import { RolePeople } from "@/components/settings/role-people";
import { RoleTitle } from "@/components/settings/role-title";
import { SettingsPage } from "@/components/settings/settings-page";
import { getCompanyPath } from "@/lib/company-paths";
import { getGroups, getRolePeople } from "@/lib/reads";
import { missing } from "@/lib/ready-or-missing";
import { type RoleRow } from "@zoonk/core/teams/settings/roles";
import { PendingTitle } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/settings/roles/[role]">;

type Given = Exclude<RoleRow, "learns">;

const GIVEN: readonly Given[] = ["leads", "writes", "runs", "owns"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Who does what") };
}

async function readRole(params: Props["params"]): Promise<Given> {
  const { role } = await params;
  return GIVEN.find((given) => given === role) ?? (await missing());
}

async function Title({ params }: Pick<Props, "params">) {
  return <RoleTitle role={await readRole(params)} />;
}

export default async function RolePage({ params }: Props) {
  const t = await getExtracted();

  return (
    <SettingsPage
      back={({ address }) => ({
        href: getCompanyPath(address, "/settings/roles"),
        label: t("Who does what"),
      })}
      params={params}
      render={async ({ address, role: mine }) => {
        const role = await readRole(params);

        const [people, groups] = await Promise.all([
          getRolePeople(address, role),
          getGroups(address),
        ]);

        return (
          <FreshVisit>
            <RolePeople
              company={address}
              groups={groups}
              isOwner={mine === "owns"}
              people={people}
              role={role}
            />
          </FreshVisit>
        );
      }}
      pendingTitle={<PendingTitle />}
      title={<Title params={params} />}
    />
  );
}
