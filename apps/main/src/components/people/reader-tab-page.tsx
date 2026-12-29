import { openPersonTab } from "@/lib/people/read-person";
import { readProfile } from "@/lib/people/read-profile";
import { PersonTabContent } from "@zoonk/learner-web/people/person-tab-content";
import { type PersonTab } from "@zoonk/learner-web/people/person-tab-list";
import { Suspense } from "react";
import { TabSkeleton } from "./profile-skeleton";

type Props = {
  /** The tab as its owner sees it, given by its page so each one loads only its own. */
  own: React.ReactNode;
  params: Promise<{ lang: string; username: string }>;
  tab: PersonTab | null;
};

async function ReaderTab({ own, params, tab: asked }: Props) {
  const { lang, username } = await params;
  const profile = await readProfile(username);

  if (profile.kind === "own") {
    return own;
  }

  if (profile.kind !== "person") {
    return null;
  }

  const { person } = profile;
  const tab = openPersonTab({ asked, language: lang, person });
  return tab && <PersonTabContent person={person} tab={tab} />;
}

export function ReaderTabPage(props: Props) {
  return (
    <Suspense fallback={<TabSkeleton />}>
      <ReaderTab {...props} />
    </Suspense>
  );
}
