import { TabSkeleton } from "@/components/people/profile-skeleton";
import { readProfile } from "@/lib/people/read-profile";
import { OwnTabContent } from "@zoonk/learner-web/people/own/own-tabs";
import { PersonTabContent } from "@zoonk/learner-web/people/person-tab-content";
import { Suspense } from "react";

type Props = LayoutProps<"/[lang]/readers/[username]/skills">;

async function ReaderSkills({ params }: Pick<Props, "params">) {
  const { username } = await params;
  const profile = await readProfile(username);

  if (profile.kind === "own") {
    return <OwnTabContent tab="skills" />;
  }

  return profile.kind === "person" && <PersonTabContent person={profile.person} tab="skills" />;
}

/** The list stays under a skill opened from it. */
export default function ReaderSkillsLayout({ children, params }: Props) {
  return (
    <>
      <Suspense fallback={<TabSkeleton />}>
        <ReaderSkills params={params} />
      </Suspense>
      {children}
    </>
  );
}
