import { NeedsPlan } from "@/components/needs-plan";
import { PauseNotice } from "@/components/pause-notice";
import { TodayShell } from "@zoonk/learn/today/today-shell";
import { TodayPage } from "@zoonk/learner-web/today/today-page";

export { getTodayMetadata as generateMetadata } from "@zoonk/learner-web/today/today-page";

export default function Today(props: PageProps<"/[host]/[lang]/today">) {
  return (
    <NeedsPlan fallback={<TodayShell />}>
      <PauseNotice />
      <TodayPage {...props} />
    </NeedsPlan>
  );
}
