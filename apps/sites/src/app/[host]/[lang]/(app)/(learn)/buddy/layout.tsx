import { NeedsPlan } from "@/components/needs-plan";
import { BuddyLayout } from "@zoonk/learner-web/buddy/buddy-layout";

export { getBuddyMetadata as generateMetadata } from "@zoonk/learner-web/buddy/buddy-layout";

export default function Buddy({ children }: LayoutProps<"/[host]/[lang]/buddy">) {
  return (
    <NeedsPlan>
      <BuddyLayout>{children}</BuddyLayout>
    </NeedsPlan>
  );
}
