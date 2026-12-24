import { SchoolOnly } from "@/components/app/school-only";
import { RoleScreen } from "@/components/roles/role-screen";
import { RoleTitle } from "@/components/roles/role-title";
import { SettingsPage } from "@/components/settings/settings-page";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassChoices } from "@zoonk/core/schools/people/get-people";
import { getRoles } from "@zoonk/core/schools/roles/get-access";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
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

  const [t, { role: key }, words, answer, classes] = await Promise.all([
    getExtracted(),
    params,
    getSchoolWords({ language, schoolId: school.id }),
    getRoles({ schoolId: school.id }),
    getClassChoices({ schoolId: school.id }),
  ]);

  const { canChange, own, roles } = readyOrMissing(answer);
  const role = roles.find((known) => known.role === decodeURIComponent(key));

  if (!role) {
    notFound();
  }

  return (
    <SettingsPage
      back={{ href: "/settings/roles", label: t("Who sees what") }}
      title={<RoleTitle name={role.name} role={role.role} />}
    >
      <RoleScreen
        canChange={canChange}
        classes={classes.status === "ready" ? classes.data : []}
        key={`${school.id}-${role.role}-${JSON.stringify(role.access)}`}
        marks={words?.marks ?? ""}
        own={own}
        role={role}
        schoolId={school.id}
        title={t("Add someone")}
      />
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
