import { openPersonTab } from "@/lib/people/read-person";
import { readProfile } from "@/lib/people/read-profile";
import { OwnTabContent } from "@zoonk/learner-web/people/own/own-tabs";
import { PersonTabContent } from "@zoonk/learner-web/people/person-tab-content";
import { type PersonTab } from "@zoonk/learner-web/people/person-tab-list";
import { Suspense } from "react";
import { TabSkeleton } from "./profile-skeleton";

type Props = { params: Promise<{ lang: string; username: string }>; tab: PersonTab | null };

async function ReaderTab({ params, tab: asked }: Props) {
  const { lang, username } = await params;
  const profile = await readProfile(username);

  if (profile.kind === "own") {
    return <OwnTabContent tab={asked ?? "experience"} />;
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
