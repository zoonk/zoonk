import { NeedsPlan } from "@/components/needs-plan";
import { PauseNotice } from "@/components/pause-notice";
import { HomeShell } from "@zoonk/learn/home/home-shell";
import { LearnPage } from "@zoonk/learner-web/home/home-page";

export { getLearnMetadata as generateMetadata } from "@zoonk/learner-web/home/home-page";

export default function Learn(props: PageProps<"/[host]/[lang]/learn">) {
  return (
    <NeedsPlan fallback={<HomeShell />}>
      <PauseNotice />
      <LearnPage {...props} />
    </NeedsPlan>
  );
}
