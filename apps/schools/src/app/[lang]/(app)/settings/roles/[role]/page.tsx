import { SchoolOnly } from "@/components/app/school-only";
import { DropRole } from "@/components/roles/drop-role";
import { RoleAreas } from "@/components/roles/role-areas";
import { RolePeople } from "@/components/roles/role-people";
import { RoleTitle } from "@/components/roles/role-title";
import { SettingsPage, SettingsSections } from "@/components/settings/settings-page";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getRoles } from "@zoonk/core/schools/roles/get-access";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { type MySchool, getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PendingTitle } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/settings/roles/[role]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Who sees what") };
}

async function Role({ params, school }: Pick<Props, "params"> & { school: MySchool }) {
  const language = await getAppLocale();

  const [t, { role: key }, words, answer, mine] = await Promise.all([
    getExtracted(),
    params,
    getSchoolWords({ language, schoolId: school.id }),
    getRoles({ schoolId: school.id }),
    getMySchools(),
  ]);

  const { canChange, own, roles } = readyOrMissing(answer);
  const role = roles.find((known) => known.role === decodeURIComponent(key));

  if (!role) {
    notFound();
  }

  const isTheirs =
    mine?.schools
      .find(({ id }) => id === school.id)
      ?.roles.some((held) => held.role === role.role) ?? false;

  return (
    <SettingsPage
      actions={canChange && <DropRole role={role} schoolId={school.id} />}
      back={{ href: "/settings/roles", label: t("Who sees what") }}
      title={<RoleTitle name={role.name} role={role.role} />}
    >
      <SettingsSections>
        <RolePeople people={role.people} />
        <RoleAreas
          hasFamilies={school.hasFamilies}
          isTheirs={isTheirs}
          key={`${school.id}-${role.role}`}
          marks={words?.marks ?? ""}
          own={canChange ? own : {}}
          role={role}
          schoolId={school.id}
        />
      </SettingsSections>
    </SettingsPage>
  );
}

async function RoleSkeleton() {
  const t = await getExtracted();

  return (
    <SettingsPage
      back={{ href: "/settings/roles", label: t("Who sees what") }}
      title={<PendingTitle />}
    >
      <span />
    </SettingsPage>
  );
}

export default function RolePage({ params }: Props) {
  return (
    <Suspense fallback={<RoleSkeleton />}>
      <SchoolOnly can={({ roles }) => roles !== undefined} next="/settings/roles">
        {({ school }) => <Role params={params} school={school} />}
      </SchoolOnly>
    </Suspense>
  );
}
