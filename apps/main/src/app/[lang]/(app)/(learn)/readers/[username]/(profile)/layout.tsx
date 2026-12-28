import { PersonGate } from "@/components/people/person-gate";
import { PersonMissing } from "@/components/people/person-not-found";
import { ProfileSkeleton } from "@/components/people/profile-skeleton";
import { followMovedPerson } from "@/lib/people/read-person";
import { readProfile } from "@/lib/people/read-profile";
import { getOwnShare } from "@zoonk/core/people/share/get-own-share";
import { OwnProfile } from "@zoonk/learner-web/people/own/own-profile";
import { PersonBlocked } from "@zoonk/learner-web/people/person-blocked";
import { PersonProfile } from "@zoonk/learner-web/people/person-profile";
import { Suspense } from "react";

type Props = LayoutProps<"/[lang]/readers/[username]">;

/** The page draws nothing without a profile, but the build checks only pages their layout renders. */
function WithoutPage({ children, page }: { children: React.ReactNode; page: React.ReactNode }) {
  return (
    <>
      {children}
      <div hidden>{page}</div>
    </>
  );
}

async function ReadProfile({ children, params }: Props) {
  const { username } = await params;
  const profile = await readProfile(username);

  switch (profile.kind) {
    case "own": {
      const share = await getOwnShare();

      return (
        <OwnProfile
          home={profile.home}
          page={profile.page}
          share={share.status === "ready" ? share.share : null}
        >
          {children}
        </OwnProfile>
      );
    }
    case "person":
      return (
        <PersonProfile isFollowing={profile.isFollowing} person={profile.person}>
          {children}
        </PersonProfile>
      );
    case "blocked":
      return (
        <WithoutPage page={children}>
          <PersonBlocked name={profile.name} username={username} />
        </WithoutPage>
      );
    case "gate":
      return (
        <WithoutPage page={children}>
          <PersonGate />
        </WithoutPage>
      );
    case "notFound":
      await followMovedPerson(params);

      return (
        <WithoutPage page={children}>
          <PersonMissing />
        </WithoutPage>
      );
    default:
      return profile satisfies never;
  }
}

/** The same address as a visitor's, for whoever has a session. */
export default function ProfileLayout(props: Props) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ReadProfile {...props} />
    </Suspense>
  );
}
